package com.chzchess.controller;

import com.chzchess.chat.ChzzkChatInfoService;
import com.chzchess.chat.ChzzkChatInfoService.ChatConnectionInfo;
import com.chzchess.chat.ChzzkChatSendService;
import com.chzchess.entity.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChzzkChatInfoService chatInfoService;
    private final ChzzkChatSendService chatSendService;

    /** 치지직 채팅 한 줄은 최대 100자 */
    public record SendChatRequest(@NotBlank @Size(max = 100) String message) {}

    @GetMapping("/connection")
    public ResponseEntity<ChatConnectionInfo> getConnection(@AuthenticationPrincipal User user) {
        if (!user.hasChzzkChannel()) {
            throw new IllegalStateException("치지직 채널이 연결되지 않은 계정이에요. 테스트 채팅으로만 플레이할 수 있어요.");
        }
        return ResponseEntity.ok(chatInfoService.getConnectionInfo(user.getChzzkUserId()));
    }

    @PostMapping("/send")
    public ResponseEntity<Void> send(@AuthenticationPrincipal User user, @Valid @RequestBody SendChatRequest request) {
        chatSendService.send(user, request.message().trim());
        return ResponseEntity.noContent().build();
    }
}
