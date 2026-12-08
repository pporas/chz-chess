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
        private boolean hasChzzkChannel;
        /** 치지직 로그인으로 받은 토큰이 있어 스트리머 계정으로 채팅을 보낼 수 있는지 */
        private boolean canSendChat;
        private String role;
    }
}