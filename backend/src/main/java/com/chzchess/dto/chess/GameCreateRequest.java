package com.chzchess.dto.chess;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GameCreateRequest {
    @NotNull
    private Long chatChannelId;

    @NotNull
    private String chatRoomName;

    private Integer timeControlMinutes = 10;
    private Integer timeIncrementSeconds = 0;
    private Boolean isRated = true;
}