package com.chzchess.controller;

import com.chzchess.auth.ChzzkOAuth2Service;
import com.chzchess.auth.JwtTokenProvider;
import com.chzchess.dto.auth.AuthResponse;
import com.chzchess.dto.auth.ChzzkAuthRequest;
import com.chzchess.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
@Slf4j
public class AuthController {

    private final UserService userService;
    private final ChzzkOAuth2Service chzzkOAuth2Service;
    private final JwtTokenProvider jwtTokenProvider;

    @GetMapping("/chzzk/url")
    public ResponseEntity<?> getChzzkAuthUrl(@RequestParam String state) {
        String url = chzzkOAuth2Service.getAuthorizationUrl(state);
        return ResponseEntity.ok().body(new AuthUrlResponse(url));
    }

    @PostMapping("/chzzk/callback")
    public ResponseEntity<AuthResponse> chzzkCallback(@RequestBody ChzzkAuthRequest request) {
        AuthResponse response = userService.authenticateWithChzzk(request.getCode());
        return ResponseEntity.ok(response);
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refreshToken(@RequestHeader("Authorization") String authHeader) {
        String refreshToken = authHeader.replace("Bearer ", "");
        if (!jwtTokenProvider.isRefreshToken(refreshToken) || !jwtTokenProvider.validateToken(refreshToken)) {
            return ResponseEntity.status(401).build();
        }

        String username = jwtTokenProvider.getUsername(refreshToken);
        var userDetails = userService.loadUserByUsername(username);

        String newAccessToken = jwtTokenProvider.createAccessToken(
                new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                        userDetails, "", userDetails.getAuthorities()));
        String newRefreshToken = jwtTokenProvider.createRefreshToken(username);

        userService.updateRefreshToken(userDetails.getId(), newRefreshToken);

        return ResponseEntity.ok(AuthResponse.builder()
                .accessToken(newAccessToken)
                .refreshToken(newRefreshToken)
                .expiresIn(3600L)
                .build());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestHeader("Authorization") String authHeader) {
        String accessToken = authHeader.replace("Bearer ", "");
        String username = jwtTokenProvider.getUsername(accessToken);
        var userDetails = userService.loadUserByUsername(username);
        userService.logout(userDetails.getId());
        return ResponseEntity.ok().build();
    }

    @GetMapping("/me")
    public ResponseEntity<AuthResponse.UserInfo> getCurrentUser(@RequestHeader("Authorization") String authHeader) {
        String accessToken = authHeader.replace("Bearer ", "");
        String username = jwtTokenProvider.getUsername(accessToken);
        var user = userService.findByChzzkUserId(username).orElseThrow();

        return ResponseEntity.ok(AuthResponse.UserInfo.builder()
                .id(user.getId())
                .chzzkUserId(user.getChzzkUserId())
                .nickname(user.getNickname())
                .profileImageUrl(user.getProfileImageUrl())
                .rating(user.getRating())
                .totalGames(user.getTotalGames())
                .wins(user.getWins())
                .losses(user.getLosses())
                .draws(user.getDraws())
                .build());
    }

    public record AuthUrlResponse(String url) {}
}