package com.chzchess.service;

import com.chzchess.dto.game.GameRecordDetail;
import com.chzchess.dto.game.GameRecordRequest;
import com.chzchess.dto.game.GameStatsResponse;
import com.chzchess.entity.GameRecord;
import com.chzchess.entity.User;
import com.chzchess.repository.GameRecordRepository;
import com.chzchess.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.NoSuchElementException;

@Service
@RequiredArgsConstructor
public class GameRecordService {

    private final GameRecordRepository gameRecordRepository;
    private final UserRepository userRepository;

    @Transactional
    public GameStatsResponse.RecordItem save(User principal, GameRecordRequest request) {
        User user = userRepository.findById(principal.getId()).orElseThrow();

        GameRecord record = gameRecordRepository.save(GameRecord.builder()
                .user(user)
                .streamerColor(request.streamerColor())
                .winner(request.winner())
                .reason(request.reason())
                .pgn(request.pgn())
                .moveCount(request.moveCount())
                .totalVotes(request.totalVotes())
                .timeControl(request.timeControl())
                .build());

        user.setTotalGames(user.getTotalGames() + 1);
        switch (request.winner()) {
            case STREAMER -> user.setWins(user.getWins() + 1);
            case VIEWERS -> user.setLosses(user.getLosses() + 1);
            case DRAW -> user.setDraws(user.getDraws() + 1);
        }
        return GameStatsResponse.RecordItem.from(record);
    }

    /** 본인 대국만 조회할 수 있다. */
    @Transactional(readOnly = true)
    public GameRecordDetail getRecord(User principal, Long id) {
        return gameRecordRepository.findByIdAndUserId(id, principal.getId())
                .map(GameRecordDetail::from)
                .orElseThrow(() -> new NoSuchElementException("기보를 찾을 수 없어요."));
    }

    @Transactional(readOnly = true)
    public GameStatsResponse getStats(User principal) {
        User user = userRepository.findById(principal.getId()).orElseThrow();
        return new GameStatsResponse(
                user.getWins(),
                user.getLosses(),
                user.getDraws(),
                gameRecordRepository.findTop30ByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                        .map(GameStatsResponse.RecordItem::from)
                        .toList()
        );
    }
}
