package com.chzchess.dto.auth;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChzzkAuthRequest {
    private String code;
    private String state;
}