package com.chzchess.controller;

import com.chzchess.dto.chess.GameCreateRequest;
import com.chzchess.dto.chess.GameResponse;
import com.chzchess.dto.chess.MoveRequest;
import com.chzchess.entity.User;
import com.chzchess.service.GameService;
import com.chzchess.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;
import java.util.List;

@RestController
@RequestMapping("/games")
@RequiredArgsConstructor
@Slf4j
public class GameController {

    private final GameService gameService;
    private final UserService userService;

    @PostMapping
    public ResponseEntity<GameResponse> createGame(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody GameCreateRequest request) {
        User user = userService.findByChzzkUserId(userDetails.getUsername()).orElseThrow();
        GameResponse game = gameService.createGame(user, request);
        return ResponseEntity.ok(game);
    }

    @PostMapping("/{gameId}/join")
    public ResponseEntity<GameResponse> joinGame(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable String gameId) {
        User user = userService.findByChzzkUserId(userDetails.getUsername()).orElseThrow();
        GameResponse game = gameService.joinGame(user, gameId);
        return ResponseEntity.ok(game);
    }

    @PostMapping("/{gameId}/move")
    public ResponseEntity<GameResponse> makeMove(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable String gameId,
            @Valid @RequestBody MoveRequest request) {
        User user = userService.findByChzzkUserId(userDetails.getUsername()).orElseThrow();
        request.setGameId(gameId);
        GameResponse game = gameService.makeMove(user, request);
        return ResponseEntity.ok(game);
    }

    @GetMapping("/{gameId}")
    public ResponseEntity<GameResponse> getGame(@PathVariable String gameId) {
        GameResponse game = gameService.getGame(gameId);
        return ResponseEntity.ok(game);
    }

    @GetMapping
    public ResponseEntity<List<GameResponse>> getMyGames(@AuthenticationPrincipal UserDetails userDetails) {
        User user = userService.findByChzzkUserId(userDetails.getUsername()).orElseThrow();
        List<GameResponse> games = gameService.getUserGames(user.getId());
        return ResponseEntity.ok(games);
    }

    // WebSocket endpoints
    @MessageMapping("/game/{gameId}/move")
    @SendTo("/topic/game/{gameId}")
    public GameResponse handleGameMove(@PathVariable String gameId, MoveRequest request) {
        // This is handled via REST, but can be used for WebSocket too
        return gameService.getGame(gameId);
    }
}