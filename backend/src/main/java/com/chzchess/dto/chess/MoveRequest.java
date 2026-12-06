package com.chzchess.dto.chess;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MoveRequest {
    @NotNull
    private Long gameId;

    @NotBlank
    private String uci; // e.g., "e2e4", "e7e5", "e1g1" (castling)

    @NotNull
    private Integer moveNumber;

    private Integer timeRemainingWhite;
    private Integer timeRemainingBlack;
}