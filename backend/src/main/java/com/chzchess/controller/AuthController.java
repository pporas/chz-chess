package com.chzchess.controller;

import com.chzchess.admin.AdminCodeVerifier;
import com.chzchess.admin.LoginAttemptLimiter;
import com.chzchess.auth.ChzzkOAuth2Service;
import com.chzchess.dto.auth.AuthResponse;
import com.chzchess.dto.auth.ChzzkAuthRequest;
import com.chzchess.entity.User;
import com.chzchess.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Slf4j
public class AuthController {

    private final UserService userService;
    private final ChzzkOAuth2Service chzzkOAuth2Service;
    private final AdminCodeVerifier adminCodeVerifier;
    private final LoginAttemptLimiter loginAttemptLimiter;

    @Value("${chzzk.dev-login-enabled:false}")
    private boolean devLoginEnabled;

    @GetMapping({"/chzzk", "/chzzk/url"})
    public ResponseEntity<AuthUrlResponse> getChzzkAuthUrl(@RequestParam(required = false) String state) {
        String resolvedState = (state != null && !state.isBlank()) ? state : UUID.randomUUID().toString();
        String url = chzzkOAuth2Service.getAuthorizationUrl(resolvedState);
        return ResponseEntity.ok(new AuthUrlResponse(url, url));
    }

    @PostMapping("/chzzk/callback")
    public ResponseEntity<AuthResponse> chzzkCallbackPost(@RequestBody ChzzkAuthRequest request) {
        return ResponseEntity.ok(userService.authenticateWithChzzk(request.getCode(), request.getState()));
    }

    @GetMapping("/chzzk/callback")
    public ResponseEntity<AuthResponse> chzzkCallbackGet(
            @RequestParam String code,
            @RequestParam(required = false) String state) {
        return ResponseEntity.ok(userService.authenticateWithChzzk(code, state));
    }

    /**
     * 테스트 로그인 입력칸. 관리자 코드면 관리자 계정으로, 아니면(테스트 로그인이 켜져 있을 때)
     * 채널 ID 또는 닉네임 계정으로 로그인한다.
     */
    @PostMapping("/dev-login")
    public ResponseEntity<?> devLogin(@RequestBody(required = false) Map<String, String> body,
                                      HttpServletRequest request) {
        String nickname = body != null ? body.get("nickname") : null;
        String channelId = body != null ? body.get("channelId") : null;
        boolean blank = (nickname == null || nickname.isBlank()) && (channelId == null || channelId.isBlank());
        if (blank) {
            return ResponseEntity.badRequest().body(Map.of("message", "다시 입력해 주세요."));
        }
        if (!loginAttemptLimiter.tryAcquire(request.getRemoteAddr())) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "시도가 너무 많아요. 1분 뒤에 다시 시도해 주세요."));
        }
        if (adminCodeVerifier.matches(nickname) || adminCodeVerifier.matches(channelId)) {
            log.info("Admin login from {}", request.getRemoteAddr());
            return ResponseEntity.ok(userService.authenticateAdmin());
        }
        if (!devLoginEnabled) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "테스트 로그인이 꺼져 있어요."));
        }
        return ResponseEntity.ok(userService.authenticateDevUser(nickname, channelId));
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, Boolean>> getConfig() {
        // 관리자 코드만 설정된 경우에도 입력칸은 보여 준다
        return ResponseEntity.ok(Map.of("devLoginEnabled", devLoginEnabled || adminCodeVerifier.isEnabled()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refreshToken(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, String> body) {
        String refreshToken = null;
        if (body != null && body.get("refreshToken") != null && !body.get("refreshToken").isBlank()) {
            refreshToken = body.get("refreshToken");
        } else if (authHeader != null && authHeader.startsWith("Bearer ")) {
            refreshToken = authHeader.substring(7);
        }

        if (refreshToken == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        try {
            return ResponseEntity.ok(userService.refreshTokens(refreshToken));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@AuthenticationPrincipal User user) {
        if (user != null) {
            userService.logout(user.getId());
        }
        return ResponseEntity.ok().build();
    }

    @GetMapping("/me")
    public ResponseEntity<AuthResponse.UserInfo> getCurrentUser(@AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(userService.toUserInfo(user));
    }

    public record AuthUrlResponse(String url, String authUrl) {}
}
