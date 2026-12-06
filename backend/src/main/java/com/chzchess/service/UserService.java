package com.chzchess.service;

import com.chzchess.auth.ChzzkOAuth2Service;
import com.chzchess.auth.JwtTokenProvider;
import com.chzchess.dto.auth.AuthResponse;
import com.chzchess.dto.auth.ChzzkTokenResponse;
import com.chzchess.dto.auth.ChzzkUserInfoResponse;
import com.chzchess.entity.User;
import com.chzchess.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserService implements UserDetailsService {

    private final UserRepository userRepository;
    private final ChzzkOAuth2Service chzzkOAuth2Service;
    private final JwtTokenProvider jwtTokenProvider;

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        return userRepository.findByChzzkUserId(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + username));
    }

    @Transactional
    public AuthResponse authenticateWithChzzk(String code) {
        // Get tokens from CHZZK
        ChzzkTokenResponse tokenResponse = chzzkOAuth2Service.getAccessToken(code).block();
        if (tokenResponse == null || tokenResponse.getAccess_token() == null) {
            throw new RuntimeException("Failed to get access token from CHZZK");
        }

        // Get user info
        ChzzkUserInfoResponse userInfo = chzzkOAuth2Service.getUserInfo(tokenResponse.getAccess_token()).block();
        if (userInfo == null) {
            throw new RuntimeException("Failed to get user info from CHZZK");
        }

        // Find or create user
        User user = userRepository.findByChzzkUserId(userInfo.getId())
                .map(existingUser -> updateUser(existingUser, userInfo, tokenResponse.getRefresh_token()))
                .orElseGet(() -> createUser(userInfo, tokenResponse.getRefresh_token()));

        user = userRepository.save(user);

        // Generate JWT tokens
        UserDetails userDetails = loadUserByUsername(user.getChzzkUserId());
        String accessToken = jwtTokenProvider.createAccessToken(
                new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                        userDetails, "", userDetails.getAuthorities()));
        String refreshToken = jwtTokenProvider.createRefreshToken(user.getChzzkUserId());

        // Save refresh token
        user.setRefreshToken(refreshToken);
        user.setRefreshTokenExpiry(new java.util.Date(System.currentTimeMillis() + jwtTokenProvider.getRemainingTime(refreshToken)));
        userRepository.save(user);

        return buildAuthResponse(user, accessToken, refreshToken);
    }

    private User createUser(ChzzkUserInfoResponse userInfo, String chzzkRefreshToken) {
        return User.builder()
                .chzzkUserId(userInfo.getId())
                .nickname(userInfo.getNickname())
                .profileImageUrl(userInfo.getProfileImageUrl())
                .role("USER")
                .isActive(true)
                .rating(1200)
                .build();
    }

    private User updateUser(User user, ChzzkUserInfoResponse userInfo, String chzzkRefreshToken) {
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
    public void updateRefreshToken(Long userId, String refreshToken) {
        userRepository.findById(userId).ifPresent(user -> {
            user.setRefreshToken(refreshToken);
            user.setRefreshTokenExpiry(new java.util.Date(System.currentTimeMillis() + jwtTokenProvider.getRemainingTime(refreshToken)));
            userRepository.save(user);
        });
    }

    @Transactional
    public void logout(Long userId) {
        userRepository.findById(userId).ifPresent(user -> {
            user.setRefreshToken(null);
            user.setRefreshTokenExpiry(null);
            userRepository.save(user);
        });
    }

    private AuthResponse buildAuthResponse(User user, String accessToken, String refreshToken) {
        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .expiresIn(3600L)
                .user(AuthResponse.UserInfo.builder()
                        .id(user.getId())
                        .chzzkUserId(user.getChzzkUserId())
                        .nickname(user.getNickname())
                        .profileImageUrl(user.getProfileImageUrl())
                        .rating(user.getRating())
                        .totalGames(user.getTotalGames())
                        .wins(user.getWins())
                        .losses(user.getLosses())
                        .draws(user.getDraws())
                        .build())
                .build();
    }
}