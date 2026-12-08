package com.chzchess.dto.auth;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChzzkTokenResponse {
    private Integer code;
    private String message;
    private Content content;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class Content {
        private String accessToken;
        private String refreshToken;
        private String tokenType;
        private Integer expiresIn;
        private String scope;
    }

    public String getAccessToken() {
        return content != null ? content.getAccessToken() : null;
    }

    public String getRefreshToken() {
        return content != null ? content.getRefreshToken() : null;
    }
}
