package com.chzchess.controller;

import com.chzchess.dto.game.GameRecordDetail;
import com.chzchess.dto.game.GameRecordRequest;
import com.chzchess.dto.game.GameStatsResponse;
import com.chzchess.entity.User;
import com.chzchess.service.GameRecordService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/games")
@RequiredArgsConstructor
public class GameRecordController {

    private final GameRecordService gameRecordService;

    @PostMapping
    public ResponseEntity<GameStatsResponse.RecordItem> save(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody GameRecordRequest request) {
        return ResponseEntity.ok(gameRecordService.save(user, request));
    }

    @GetMapping("/{id}")
    public ResponseEntity<GameRecordDetail> get(@AuthenticationPrincipal User user, @PathVariable Long id) {
        return ResponseEntity.ok(gameRecordService.getRecord(user, id));
    }

    @GetMapping("/stats")
    public ResponseEntity<GameStatsResponse> stats(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(gameRecordService.getStats(user));
    }
}
