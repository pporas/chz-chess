package com.chzchess.dto.auth;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChzzkUserInfoResponse {
    private String id;
    private String nickname;
    private String profileImageUrl;
    private String email;
    private Boolean isVerified;
}