package com.chzchess.dto.auth;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuthResponse {
    private String accessToken;
    private String refreshToken;
    private Long expiresIn;
    private UserInfo user;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UserInfo {
        private Long id;
        private String chzzkUserId;
        private String nickname;
        private String profileImageUrl;
        private Integer rating;
        private Integer totalGames;
        private Integer wins;
        private Integer losses;
        private Integer draws;
    }
}