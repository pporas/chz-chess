package com.chzchess.dto.game;

import com.chzchess.entity.GameRecord;

import java.time.LocalDateTime;
import java.util.List;

public record GameStatsResponse(int wins, int losses, int draws, List<RecordItem> recent) {

    public record RecordItem(
            Long id,
            GameRecord.Side streamerColor,
            GameRecord.Winner winner,
            String reason,
            int moveCount,
            int totalVotes,
            String timeControl,
            LocalDateTime createdAt
    ) {
        public static RecordItem from(GameRecord record) {
            return new RecordItem(
                    record.getId(),
                    record.getStreamerColor(),
                    record.getWinner(),
                    record.getReason(),
                    record.getMoveCount(),
                    record.getTotalVotes(),
                    record.getTimeControl(),
                    record.getCreatedAt()
            );
        }
    }
}
