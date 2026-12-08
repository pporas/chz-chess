package com.chzchess.service;

import com.chzchess.auth.ChzzkOAuth2Service;
import com.chzchess.auth.JwtTokenProvider;
import com.chzchess.auth.TokenCipher;
import com.chzchess.dto.auth.AuthResponse;
import com.chzchess.dto.auth.ChzzkTokenResponse;
import com.chzchess.dto.auth.ChzzkUserInfoResponse;
import com.chzchess.entity.User;
import com.chzchess.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserService implements UserDetailsService {

    private static final Pattern CHANNEL_ID_PATTERN = Pattern.compile("^[0-9a-f]{32}$");

    private final UserRepository userRepository;
    private final ChzzkOAuth2Service chzzkOAuth2Service;
    private final JwtTokenProvider jwtTokenProvider;
    private final TokenCipher tokenCipher;

    @Override
    public User loadUserByUsername(String username) throws UsernameNotFoundException {
        return userRepository.findByChzzkUserId(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + username));
    }

    @Transactional
    public AuthResponse authenticateWithChzzk(String code, String state) {
        ChzzkTokenResponse tokenResponse = chzzkOAuth2Service.getAccessToken(code, state);
        if (tokenResponse == null || tokenResponse.getAccessToken() == null) {
            throw new IllegalArgumentException("Failed to get access token from CHZZK");
        }

        ChzzkUserInfoResponse userInfo = chzzkOAuth2Service.getUserInfo(tokenResponse.getAccessToken());
        if (userInfo == null || userInfo.getId() == null) {
            throw new IllegalArgumentException("Failed to get user info from CHZZK");
        }

        User user = userRepository.findByChzzkUserId(userInfo.getId())
                .map(existingUser -> updateUser(existingUser, userInfo))
                .orElseGet(() -> createUser(userInfo));
        storeChzzkTokens(user, tokenResponse);

        return issueTokensAndSave(user);
    }

    /**
     * 개발/테스트용 로그인. 채널 ID가 있으면 해당 치지직 채널의 채팅을 읽을 수 있는 계정으로,
     * 없으면 채팅 연결 없이 테스트 채팅만 쓸 수 있는 닉네임 계정으로 로그인한다.
     */
    @Transactional
    public AuthResponse authenticateDevUser(String nickname, String channelId) {
        String safeName = (nickname == null || nickname.isBlank()) ? null : nickname.trim();

        if (channelId != null && !channelId.isBlank()) {
            String id = channelId.trim().toLowerCase();
            if (!CHANNEL_ID_PATTERN.matcher(id).matches()) {
                throw new IllegalArgumentException("치지직 채널 ID 형식이 아니에요. (32자리 영문/숫자)");
            }
            ChzzkUserInfoResponse info = chzzkOAuth2Service.fetchChannel(id)
                    .orElse(ChzzkUserInfoResponse.builder().id(id).profileImageUrl("").build());
            String name = info.getNickname() != null && !info.getNickname().isBlank()
                    ? info.getNickname()
                    : (safeName != null ? safeName : "스트리머");
            info.setNickname(name);

            User user = userRepository.findByChzzkUserId(id)
                    .map(existing -> updateUser(existing, info))
                    .orElseGet(() -> createUser(info));
            return issueTokensAndSave(user);
        }

        String name = safeName != null ? safeName : "Player1";
        String chzzkUserId = User.DEV_USER_PREFIX + name.toLowerCase();
        User user = userRepository.findByChzzkUserId(chzzkUserId)
                .orElseGet(() -> User.builder()
                        .chzzkUserId(chzzkUserId)
                        .profileImageUrl("")
                        .build());
        user.setNickname(name);
        return issueTokensAndSave(user);
    }

    @Transactional
    public AuthResponse refreshTokens(String refreshToken) {
        var claims = jwtTokenProvider.parseAndValidateClaims(refreshToken);
        if (!jwtTokenProvider.isRefreshToken(claims)) {
            throw new IllegalArgumentException("Invalid refresh token");
        }

        String username = claims.getSubject();
        User user = loadUserByUsername(username);

        if (user.getRefreshToken() == null || !user.getRefreshToken().equals(refreshToken)) {
            throw new IllegalArgumentException("Refresh token revoked or mismatched");
        }

        return issueTokensAndSave(user);
    }

    /** 관리자 코드로 들어온 경우 관리자 전용 계정으로 로그인한다. */
    @Transactional
    public AuthResponse authenticateAdmin() {
        User admin = userRepository.findByChzzkUserId(User.ADMIN_USER_ID)
                .orElseGet(() -> User.builder()
                        .chzzkUserId(User.ADMIN_USER_ID)
                        .nickname("관리자")
                        .profileImageUrl("")
                        .build());
        admin.setRole("ADMIN");
        admin.setIsActive(true);
        return issueTokensAndSave(admin);
    }

    private AuthResponse issueTokensAndSave(User user) {
        if (!user.isEnabled()) {
            throw new IllegalStateException("이용이 제한된 계정이에요. 관리자에게 문의해 주세요.");
        }
        String accessToken = jwtTokenProvider.createAccessToken(user.getChzzkUserId());
        String refreshToken = jwtTokenProvider.createRefreshToken(user.getChzzkUserId());

        user.setRefreshToken(refreshToken);
        user.setRefreshTokenExpiry(LocalDateTime.now().plus(
                jwtTokenProvider.getRefreshTokenExpirationMs(), ChronoUnit.MILLIS));
        user = userRepository.save(user);

        return buildAuthResponse(user, accessToken, refreshToken);
    }

    /** 치지직 토큰을 암호화해 저장한다. 만료 1분 전부터는 만료로 본다. */
    public void storeChzzkTokens(User user, ChzzkTokenResponse token) {
        user.setChzzkAccessToken(tokenCipher.encrypt(token.getAccessToken()));
        if (token.getRefreshToken() != null) {
            user.setChzzkRefreshToken(tokenCipher.encrypt(token.getRefreshToken()));
        }
        int expiresIn = token.getContent() != null && token.getContent().getExpiresIn() != null
                ? token.getContent().getExpiresIn() : 3600;
        user.setChzzkTokenExpiry(LocalDateTime.now().plusSeconds(Math.max(0, expiresIn - 60)));
    }

    private User createUser(ChzzkUserInfoResponse userInfo) {
        return User.builder()
                .chzzkUserId(userInfo.getId())
                .nickname(userInfo.getNickname())
                .profileImageUrl(userInfo.getProfileImageUrl())
                .build();
    }

    private User updateUser(User user, ChzzkUserInfoResponse userInfo) {
        user.setNickname(userInfo.getNickname());
        user.setProfileImageUrl(userInfo.getProfileImageUrl());
        return user;
    }

    public Optional<User> findByChzzkUserId(String chzzkUserId) {
        return userRepository.findByChzzkUserId(chzzkUserId);
    }

    public Optional<User> findById(Long id) {
        return userRepository.findById(id);
    }

    @Transactional
    public void logout(Long userId) {
        userRepository.findById(userId).ifPresent(user -> {
            user.setRefreshToken(null);
            user.setRefreshTokenExpiry(null);
            user.clearChzzkTokens();
            userRepository.save(user);
        });
    }

    public AuthResponse.UserInfo toUserInfo(User user) {
        return AuthResponse.UserInfo.builder()
                .id(user.getId())
                .chzzkUserId(user.getChzzkUserId())
                .nickname(user.getNickname())
                .profileImageUrl(user.getProfileImageUrl())
                .hasChzzkChannel(user.hasChzzkChannel())
                .canSendChat(user.canSendChzzkChat())
                .role(user.getRole())
                .build();
    }

    private AuthResponse buildAuthResponse(User user, String accessToken, String refreshToken) {
        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .expiresIn(jwtTokenProvider.getAccessTokenExpirationSeconds())
                .user(toUserInfo(user))
                .build();
    }
}
