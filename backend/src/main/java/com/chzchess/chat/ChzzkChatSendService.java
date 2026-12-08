package com.chzchess.chat;

import com.chzchess.auth.ChzzkOAuth2Service;
import com.chzchess.auth.TokenCipher;
import com.chzchess.dto.auth.ChzzkTokenResponse;
import com.chzchess.entity.User;
import com.chzchess.repository.UserRepository;
import com.chzchess.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.LocalDateTime;

/** 스트리머 계정으로 치지직 채팅을 보낸다. 액세스 토큰이 만료됐으면 리프레시 토큰으로 갱신한다. */
@Slf4j
@Service
@RequiredArgsConstructor
public class ChzzkChatSendService {

    private static final String RELOGIN = "치지직으로 다시 로그인하면 채팅을 보낼 수 있어요.";

    private final ChzzkOAuth2Service oauth;
    private final TokenCipher tokenCipher;
    private final UserService userService;
    private final UserRepository userRepository;

    // 갱신된 토큰은 전송이 실패해도 저장해야 한다 (리프레시 토큰은 한 번 쓰면 바뀐다)
    @Transactional(noRollbackFor = RuntimeException.class)
    public void send(User principal, String message) {
        User user = userRepository.findById(principal.getId()).orElseThrow();
        if (!user.canSendChzzkChat()) {
            throw new IllegalStateException(RELOGIN);
        }

        try {
            try {
                oauth.sendChat(validAccessToken(user, false), message);
            } catch (RestClientResponseException e) {
                // 시계 차이 등으로 먼저 만료된 경우 한 번만 갱신 후 다시 보낸다
                if (e.getStatusCode().value() != 401) throw e;
                oauth.sendChat(validAccessToken(user, true), message);
            }
        } catch (RestClientResponseException e) {
            int status = e.getStatusCode().value();
            log.warn("CHZZK chat send failed: status={}, body={}", status, e.getResponseBodyAsString());
            if (status == 401 || status == 403) {
                throw new IllegalStateException("채팅 쓰기 권한이 없어요. 치지직 개발자 센터에서 \"채팅 메시지 쓰기\" 권한을 켜고 다시 로그인해 주세요.");
            }
            throw new IllegalStateException("치지직 채팅 전송에 실패했어요. (" + status + ")");
        } catch (RestClientException e) {
            log.warn("CHZZK chat send failed: {}", e.getMessage());
            throw new IllegalStateException("치지직 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
    }

    private String validAccessToken(User user, boolean forceRefresh) {
        String access = tokenCipher.decrypt(user.getChzzkAccessToken());
        boolean expired = user.getChzzkTokenExpiry() == null || user.getChzzkTokenExpiry().isBefore(LocalDateTime.now());
        if (access != null && !expired && !forceRefresh) {
            return access;
        }

        String refresh = tokenCipher.decrypt(user.getChzzkRefreshToken());
        if (refresh == null) {
            user.clearChzzkTokens();
            throw new IllegalStateException(RELOGIN);
        }
        try {
            ChzzkTokenResponse renewed = oauth.refreshAccessToken(refresh);
            if (renewed == null || renewed.getAccessToken() == null) throw new IllegalArgumentException("empty token");
            userService.storeChzzkTokens(user, renewed);
            return renewed.getAccessToken();
        } catch (IllegalArgumentException e) {
            // 리프레시 토큰도 만료/폐기됨 → 다시 로그인해야 한다
            user.clearChzzkTokens();
            throw new IllegalStateException(RELOGIN);
        }
    }
}
