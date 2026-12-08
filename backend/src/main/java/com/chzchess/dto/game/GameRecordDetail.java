package com.chzchess.dto.game;

import com.chzchess.entity.GameRecord;

import java.time.LocalDateTime;

public record GameRecordDetail(
        Long id,
        GameRecord.Side streamerColor,
        GameRecord.Winner winner,
        String reason,
        String pgn,
        int moveCount,
        int totalVotes,
        String timeControl,
        LocalDateTime createdAt
) {
    public static GameRecordDetail from(GameRecord record) {
        return new GameRecordDetail(
                record.getId(),
                record.getStreamerColor(),
                record.getWinner(),
                record.getReason(),
                record.getPgn(),
                record.getMoveCount(),
                record.getTotalVotes(),
                record.getTimeControl(),
                record.getCreatedAt()
        );
    }
}
