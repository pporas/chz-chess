package com.chzchess.dto.chess;

import com.chzchess.entity.Game;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GameResponse {
    private Long id;
    private String gameId;
    private PlayerInfo whitePlayer;
    private PlayerInfo blackPlayer;
    private String status;
    private String fen;
    private String pgn;
    private String result;
    private Integer whiteRatingBefore;
    private Integer blackRatingBefore;
    private Integer whiteRatingAfter;
    private Integer blackRatingAfter;
    private Long chatChannelId;
    private String chatRoomName;
    private LocalDateTime createdAt;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
    private List<MoveInfo> moves;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PlayerInfo {
        private Long id;
        private String nickname;
        private String profileImageUrl;
        private Integer rating;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class MoveInfo {
        private Integer moveNumber;
        private String san;
        private String uci;
        private Boolean isWhiteMove;
        private String fenAfter;
        private Integer timeRemainingWhite;
        private Integer timeRemainingBlack;
        private LocalDateTime createdAt;
    }

    public static GameResponse from(Game game, List<Move> moves) {
        GameResponse response = GameResponse.builder()
                .id(game.getId())
                .gameId(game.getGameId())
                .status(game.getStatus())
                .fen(game.getFen())
                .pgn(game.getPgn())
                .result(game.getResult())
                .whiteRatingBefore(game.getWhiteRatingBefore())
                .blackRatingBefore(game.getBlackRatingBefore())
                .whiteRatingAfter(game.getWhiteRatingAfter())
                .blackRatingAfter(game.getBlackRatingAfter())
                .chatChannelId(game.getChatChannelId())
                .chatRoomName(game.getChatRoomName())
                .createdAt(game.getCreatedAt())
                .startedAt(game.getStartedAt())
                .finishedAt(game.getFinishedAt())
                .build();

        if (game.getWhitePlayer() != null) {
            response.setWhitePlayer(PlayerInfo.builder()
                    .id(game.getWhitePlayer().getId())
                    .nickname(game.getWhitePlayer().getNickname())
                    .profileImageUrl(game.getWhitePlayer().getProfileImageUrl())
                    .rating(game.getWhitePlayer().getRating())
                    .build());
        }

        if (game.getBlackPlayer() != null) {
            response.setBlackPlayer(PlayerInfo.builder()
                    .id(game.getBlackPlayer().getId())
                    .nickname(game.getBlackPlayer().getNickname())
                    .profileImageUrl(game.getBlackPlayer().getProfileImageUrl())
                    .rating(game.getBlackPlayer().getRating())
                    .build());
        }

        if (moves != null) {
            response.setMoves(moves.stream().map(move -> MoveInfo.builder()
                    .moveNumber(move.getMoveNumber())
                    .san(move.getSan())
                    .uci(move.getUci())
                    .isWhiteMove(move.getIsWhiteMove())
                    .fenAfter(move.getFenAfter())
                    .timeRemainingWhite(move.getTimeRemainingWhite())
                    .timeRemainingBlack(move.getTimeRemainingBlack())
                    .createdAt(move.getCreatedAt())
                    .build()).toList());
        }

        return response;
    }
}