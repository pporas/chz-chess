package com.chzchess.dto.game;

import com.chzchess.entity.GameRecord;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record GameRecordRequest(
        @NotNull GameRecord.Side streamerColor,
        @NotNull GameRecord.Winner winner,
        @NotBlank @Size(max = 30) String reason,
        @Size(max = 20000) String pgn,
        @NotNull @Min(0) Integer moveCount,
        @NotNull @Min(0) Integer totalVotes,
        @Pattern(regexp = "^\\d{1,3}(\\+\\d{1,3})?$") String timeControl
) {}
