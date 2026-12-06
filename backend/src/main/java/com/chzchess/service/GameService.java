package com.chzchess.service;

import com.chzchess.dto.chess.GameCreateRequest;
import com.chzchess.dto.chess.GameResponse;
import com.chzchess.dto.chess.MoveRequest;
import com.chzchess.entity.Game;
import com.chzchess.entity.Move;
import com.chzchess.entity.User;
import com.chzchess.repository.GameRepository;
import com.chzchess.repository.MoveRepository;
import com.chzchess.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
@Slf4j
public class GameService {

    private final GameRepository gameRepository;
    private final MoveRepository moveRepository;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final ChessEngineService chessEngineService;

    // In-memory game state for real-time play
    private final ConcurrentHashMap<String, GameState> activeGames = new ConcurrentHashMap<>();

    @Transactional
    public GameResponse createGame(User creator, GameCreateRequest request) {
        Game game = Game.builder()
                .gameId(UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .whitePlayer(creator)
                .status("WAITING")
                .chatChannelId(request.getChatChannelId())
                .chatRoomName(request.getChatRoomName())
                .whiteRatingBefore(creator.getRating())
                .fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
                .build();

        game = gameRepository.save(game);

        // Initialize in-memory game state
        GameState gameState = new GameState();
        gameState.setGameId(game.getGameId());
        gameState.setWhitePlayerId(creator.getId());
        gameState.setFen(game.getFen());
        gameState.setStatus("WAITING");
        activeGames.put(game.getGameId(), gameState);

        return GameResponse.from(game, List.of());
    }

    @Transactional
    public GameResponse joinGame(User player, String gameId) {
        Game game = gameRepository.findByGameId(gameId)
                .orElseThrow(() -> new RuntimeException("Game not found: " + gameId));

        if (game.getBlackPlayer() != null) {
            throw new RuntimeException("Game already has two players");
        }

        if (game.getWhitePlayer().getId().equals(player.getId())) {
            throw new RuntimeException("Cannot join your own game");
        }

        game.setBlackPlayer(player);
        game.setBlackRatingBefore(player.getRating());
        game.setStatus("IN_PROGRESS");
        game.setStartedAt(LocalDateTime.now());
        game = gameRepository.save(game);

        // Update in-memory state
        GameState gameState = activeGames.get(gameId);
        if (gameState != null) {
            gameState.setBlackPlayerId(player.getId());
            gameState.setStatus("IN_PROGRESS");
        }

        // Notify both players
        notifyGameUpdate(game.getGameId(), GameResponse.from(game, List.of()));

        return GameResponse.from(game, List.of());
    }

    @Transactional
    public GameResponse makeMove(User player, MoveRequest request) {
        Game game = gameRepository.findByGameId(request.getGameId())
                .orElseThrow(() -> new RuntimeException("Game not found: " + request.getGameId()));

        if (!game.getStatus().equals("IN_PROGRESS")) {
            throw new RuntimeException("Game is not in progress");
        }

        boolean isWhiteTurn = game.getFen().split(" ")[1].equals("w");
        boolean isWhitePlayer = game.getWhitePlayer() != null && game.getWhitePlayer().getId().equals(player.getId());
        boolean isBlackPlayer = game.getBlackPlayer() != null && game.getBlackPlayer().getId().equals(player.getId());

        if ((isWhiteTurn && !isWhitePlayer) || (!isWhiteTurn && !isBlackPlayer)) {
            throw new RuntimeException("Not your turn");
        }

        // Validate move using chess engine
        String newFen = chessEngineService.makeMove(game.getFen(), request.getUci());
        if (newFen == null) {
            throw new RuntimeException("Invalid move: " + request.getUci());
        }

        // Get SAN notation
        String san = chessEngineService.getSan(game.getFen(), request.getUci());

        // Save move
        Move move = Move.builder()
                .game(game)
                .player(player)
                .san(san)
                .uci(request.getUci())
                .moveNumber(request.getMoveNumber())
                .isWhiteMove(isWhiteTurn)
                .fenAfter(newFen)
                .timeRemainingWhite(request.getTimeRemainingWhite())
                .timeRemainingBlack(request.getTimeRemainingBlack())
                .build();
        moveRepository.save(move);

        // Update game
        game.setFen(newFen);
        game.setPgn(buildPgn(game.getPgn(), san, request.getMoveNumber(), isWhiteTurn));

        // Check game end
        GameResult result = chessEngineService.checkGameEnd(newFen);
        if (result != GameResult.ONGOING) {
            game.setStatus("FINISHED");
            game.setFinishedAt(LocalDateTime.now());
            game.setResult(result.getResultString());
            updateRatings(game, result);
        }

        game = gameRepository.save(game);

        // Update in-memory state
        GameState gameState = activeGames.get(game.getGameId());
        if (gameState != null) {
            gameState.setFen(newFen);
            gameState.setStatus(game.getStatus());
        }

        GameResponse response = GameResponse.from(game, moveRepository.findByGameIdOrderByMoveNumberAsc(game.getId()));
        notifyGameUpdate(game.getGameId(), response);

        return response;
    }

    private String buildPgn(String currentPgn, String san, int moveNumber, boolean isWhiteMove) {
        if (currentPgn == null || currentPgn.isEmpty()) {
            return (isWhiteMove ? moveNumber + ". " : "") + san;
        }
        if (isWhiteMove) {
            return currentPgn + " " + moveNumber + ". " + san;
        } else {
            return currentPgn + " " + san;
        }
    }

    private void updateRatings(Game game, GameResult result) {
        User white = game.getWhitePlayer();
        User black = game.getBlackPlayer();

        if (white == null || black == null) return;

        int whiteRating = white.getRating();
        int blackRating = black.getRating();

        double expectedWhite = 1.0 / (1.0 + Math.pow(10, (blackRating - whiteRating) / 400.0));
        double expectedBlack = 1.0 - expectedWhite;

        double scoreWhite, scoreBlack;
        switch (result) {
            case WHITE_WINS:
                scoreWhite = 1.0; scoreBlack = 0.0;
                white.setWins(white.getWins() + 1);
                black.setLosses(black.getLosses() + 1);
                break;
            case BLACK_WINS:
                scoreWhite = 0.0; scoreBlack = 1.0;
                white.setLosses(white.getLosses() + 1);
                black.setWins(black.getWins() + 1);
                break;
            case DRAW:
                scoreWhite = 0.5; scoreBlack = 0.5;
                white.setDraws(white.getDraws() + 1);
                black.setDraws(black.getDraws() + 1);
                break;
            default:
                return;
        }

        int kFactor = 32;
        int newWhiteRating = whiteRating + (int) Math.round(kFactor * (scoreWhite - expectedWhite));
        int newBlackRating = blackRating + (int) Math.round(kFactor * (scoreBlack - expectedBlack));

        game.setWhiteRatingAfter(newWhiteRating);
        game.setBlackRatingAfter(newBlackRating);

        white.setRating(newWhiteRating);
        black.setRating(newBlackRating);
        white.setTotalGames(white.getTotalGames() + 1);
        black.setTotalGames(black.getTotalGames() + 1);

        userRepository.save(white);
        userRepository.save(black);
    }

    public GameResponse getGame(String gameId) {
        Game game = gameRepository.findByGameId(gameId)
                .orElseThrow(() -> new RuntimeException("Game not found: " + gameId));
        List<Move> moves = moveRepository.findByGameIdOrderByMoveNumberAsc(game.getId());
        return GameResponse.from(game, moves);
    }

    public List<GameResponse> getUserGames(Long userId) {
        List<Game> games = gameRepository.findByWhitePlayerIdOrBlackPlayerIdOrderByCreatedAtDesc(userId, userId);
        return games.stream()
                .map(game -> GameResponse.from(game, moveRepository.findByGameIdOrderByMoveNumberAsc(game.getId())))
                .toList();
    }

    private void notifyGameUpdate(String gameId, GameResponse game) {
        messagingTemplate.convertAndSend("/topic/game/" + gameId, game);
    }

    // Inner classes
    public static class GameState {
        private String gameId;
        private Long whitePlayerId;
        private Long blackPlayerId;
        private String fen;
        private String status;

        public String getGameId() { return gameId; }
        public void setGameId(String gameId) { this.gameId = gameId; }
        public Long getWhitePlayerId() { return whitePlayerId; }
        public void setWhitePlayerId(Long whitePlayerId) { this.whitePlayerId = whitePlayerId; }
        public Long getBlackPlayerId() { return blackPlayerId; }
        public void setBlackPlayerId(Long blackPlayerId) { this.blackPlayerId = blackPlayerId; }
        public String getFen() { return fen; }
        public void setFen(String fen) { this.fen = fen; }
        public String getStatus() { return status; }
        public void setStatus(String status) { this.status = status; }
    }

    public enum GameResult {
        WHITE_WINS("1-0"),
        BLACK_WINS("0-1"),
        DRAW("1/2-1/2"),
        ONGOING("*");

        private final String resultString;
        GameResult(String resultString) { this.resultString = resultString; }
        public String getResultString() { return resultString; }
    }
}