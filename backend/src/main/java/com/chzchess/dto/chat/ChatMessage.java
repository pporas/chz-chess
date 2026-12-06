package com.chzchess.dto.chat;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatMessage {
    private String messageType; // "chat", "move", "game_start", "game_end", "user_join", "user_leave"
    private String userId;
    private String nickname;
    private String profileImageUrl;
    private String content;
    private Long timestamp;
    private MoveData moveData;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class MoveData {
        private String uci;
        private String san;
        private String fen;
        private Integer moveNumber;
        private Boolean isWhiteMove;
    }
}