package com.chzchess.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@Slf4j
public class ChessEngineService {

    // Piece values for evaluation
    private static final Map<Character, Integer> PIECE_VALUES = Map.of(
            'P', 100, 'N', 320, 'B', 330, 'R', 500, 'Q', 900, 'K', 20000,
            'p', -100, 'n', -320, 'b', -330, 'r', -500, 'q', -900, 'k', -20000
    );

    // Direction vectors for pieces
    private static final int[][] KNIGHT_MOVES = {{-2,-1},{-2,1},{-1,-2},{-1,2},{1,-2},{1,2},{2,-1},{2,1}};
    private static final int[][] KING_MOVES = {{-1,-1},{-1,0},{-1,1},{0,-1},{0,1},{1,-1},{1,0},{1,1}};
    private static final int[][] BISHOP_DIRS = {{-1,-1},{-1,1},{1,-1},{1,1}};
    private static final int[][] ROOK_DIRS = {{-1,0},{1,0},{0,-1},{0,1}};
    private static final int[][] QUEEN_DIRS = {{-1,-1},{-1,0},{-1,1},{0,-1},{0,1},{1,-1},{1,0},{1,1}};

    public String makeMove(String fen, String uci) {
        try {
            Board board = new Board(fen);
            Move move = parseUci(uci);

            if (!board.isLegalMove(move)) {
                return null;
            }

            board.makeMove(move);
            return board.toFen();
        } catch (Exception e) {
            log.debug("Invalid move {} from FEN {}: {}", uci, fen, e.getMessage());
            return null;
        }
    }

    public String getSan(String fen, String uci) {
        try {
            Board board = new Board(fen);
            Move move = parseUci(uci);
            return board.getSan(move);
        } catch (Exception e) {
            return uci;
        }
    }

    public GameService.GameResult checkGameEnd(String fen) {
        try {
            Board board = new Board(fen);
            if (board.isCheckmate()) {
                return board.isWhiteToMove() ? GameService.GameResult.BLACK_WINS : GameService.GameResult.WHITE_WINS;
            }
            if (board.isStalemate() || board.isInsufficientMaterial() || board.isFiftyMoveRule() || board.isThreefoldRepetition()) {
                return GameService.GameResult.DRAW;
            }
            return GameService.GameResult.ONGOING;
        } catch (Exception e) {
            return GameService.GameResult.ONGOING;
        }
    }

    public List<String> getLegalMoves(String fen) {
        try {
            Board board = new Board(fen);
            return board.generateLegalMoves().stream()
                    .map(this::moveToUci)
                    .toList();
        } catch (Exception e) {
            return List.of();
        }
    }

    private Move parseUci(String uci) {
        // UCI format: e2e4, e7e8q (promotion)
        Pattern pattern = Pattern.compile("([a-h][1-8])([a-h][1-8])([qrbn])?");
        Matcher matcher = pattern.matcher(uci);
        if (!matcher.matches()) {
            throw new IllegalArgumentException("Invalid UCI format: " + uci);
        }

        String from = matcher.group(1);
        String to = matcher.group(2);
        String promotion = matcher.group(3);

        return new Move(
                squareToIndex(from),
                squareToIndex(to),
                promotion != null ? promotion.charAt(0) : 0
        );
    }

    private String moveToUci(Move move) {
        String from = indexToSquare(move.from);
        String to = indexToSquare(move.to);
        if (move.promotion != 0) {
            return from + to + Character.toLowerCase(move.promotion);
        }
        return from + to;
    }

    private int squareToIndex(String square) {
        int file = square.charAt(0) - 'a';
        int rank = square.charAt(1) - '1';
        return rank * 8 + file;
    }

    private String indexToSquare(int index) {
        int file = index % 8;
        int rank = index / 8;
        return "" + (char)('a' + file) + (rank + 1);
    }

    // Inner classes for board representation
    static class Board {
        private final char[] squares = new char[64];
        private boolean whiteToMove;
        private String castlingRights;
        private String enPassantSquare;
        private int halfmoveClock;
        private int fullmoveNumber;
        private final Map<String, Integer> positionHistory = new HashMap<>();

        Board(String fen) {
            parseFen(fen);
        }

        private void parseFen(String fen) {
            String[] parts = fen.split(" ");
            String piecePlacement = parts[0];
            whiteToMove = parts[1].equals("w");
            castlingRights = parts[2];
            enPassantSquare = parts[3];
            halfmoveClock = Integer.parseInt(parts[4]);
            fullmoveNumber = Integer.parseInt(parts[5]);

            Arrays.fill(squares, '.');
            int index = 0;
            for (char c : piecePlacement.toCharArray()) {
                if (c == '/') continue;
                if (Character.isDigit(c)) {
                    index += c - '0';
                } else {
                    squares[index++] = c;
                }
            }

            // Record position for repetition detection
            String posKey = getPositionKey();
            positionHistory.put(posKey, positionHistory.getOrDefault(posKey, 0) + 1);
        }

        public String toFen() {
            StringBuilder sb = new StringBuilder();
            for (int rank = 7; rank >= 0; rank--) {
                int empty = 0;
                for (int file = 0; file < 8; file++) {
                    char piece = squares[rank * 8 + file];
                    if (piece == '.') {
                        empty++;
                    } else {
                        if (empty > 0) {
                            sb.append(empty);
                            empty = 0;
                        }
                        sb.append(piece);
                    }
                }
                if (empty > 0) sb.append(empty);
                if (rank > 0) sb.append('/');
            }
            sb.append(' ').append(whiteToMove ? 'w' : 'b');
            sb.append(' ').append(castlingRights.isEmpty() ? "-" : castlingRights);
            sb.append(' ').append(enPassantSquare.isEmpty() ? "-" : enPassantSquare);
            sb.append(' ').append(halfmoveClock);
            sb.append(' ').append(fullmoveNumber);
            return sb.toString();
        }

        public boolean isWhiteToMove() { return whiteToMove; }

        public boolean isLegalMove(Move move) {
            List<Move> legalMoves = generateLegalMoves();
            return legalMoves.stream().anyMatch(m -> m.equals(move));
        }

        public void makeMove(Move move) {
            char piece = squares[move.from];
            char captured = squares[move.to];
            boolean isPawn = Character.toLowerCase(piece) == 'p';
            boolean isCapture = captured != '.';
            boolean isCastling = isPawn ? false : (piece == 'K' || piece == 'k') && Math.abs(move.from - move.to) == 2;
            boolean isEnPassant = isPawn && move.to == squareToIndex(enPassantSquare);

            // Update board
            squares[move.to] = move.promotion != 0 ? (whiteToMove ? Character.toUpperCase(move.promotion) : Character.toLowerCase(move.promotion)) : piece;
            squares[move.from] = '.';

            // Handle castling
            if (isCastling) {
                if (move.to > move.from) { // Kingside
                    squares[move.from + 1] = squares[move.to + 1];
                    squares[move.to + 1] = '.';
                } else { // Queenside
                    squares[move.from - 1] = squares[move.to - 2];
                    squares[move.to - 2] = '.';
                }
            }

            // Handle en passant
            if (isEnPassant) {
                int capturedPawnIndex = whiteToMove ? move.to - 8 : move.to + 8;
                squares[capturedPawnIndex] = '.';
            }

            // Update castling rights
            updateCastlingRights(piece, move.from, move.to);

            // Update en passant square
            enPassantSquare = "";
            if (isPawn && Math.abs(move.from - move.to) == 16) {
                int epIndex = whiteToMove ? move.from + 8 : move.from - 8;
                enPassantSquare = indexToSquare(epIndex);
            }

            // Update clocks
            if (isPawn || isCapture) {
                halfmoveClock = 0;
            } else {
                halfmoveClock++;
            }

            if (!whiteToMove) fullmoveNumber++;

            whiteToMove = !whiteToMove;

            // Record position
            String posKey = getPositionKey();
            positionHistory.put(posKey, positionHistory.getOrDefault(posKey, 0) + 1);
        }

        private void updateCastlingRights(char piece, int from, int to) {
            StringBuilder newRights = new StringBuilder(castlingRights);
            if (piece == 'K') {
                newRights = new StringBuilder(newRights.toString().replace("K", "").replace("Q", ""));
            } else if (piece == 'k') {
                newRights = new StringBuilder(newRights.toString().replace("k", "").replace("q", ""));
            } else if (piece == 'R') {
                if (from == 0) newRights = new StringBuilder(newRights.toString().replace("Q", ""));
                if (from == 7) newRights = new StringBuilder(newRights.toString().replace("K", ""));
            } else if (piece == 'r') {
                if (from == 56) newRights = new StringBuilder(newRights.toString().replace("q", ""));
                if (from == 63) newRights = new StringBuilder(newRights.toString().replace("k", ""));
            }
            // Also check if rook was captured
            if (to == 0 || (isCastling && to == 2)) newRights = new StringBuilder(newRights.toString().replace("Q", ""));
            if (to == 7 || (isCastling && to == 6)) newRights = new StringBuilder(newRights.toString().replace("K", ""));
            if (to == 56) newRights = new StringBuilder(newRights.toString().replace("q", ""));
            if (to == 63) newRights = new StringBuilder(newRights.toString().replace("k", ""));
            castlingRights = newRights.toString();
        }

        public String getSan(Move move) {
            char piece = squares[move.from];
            char captured = squares[move.to];
            boolean isPawn = Character.toLowerCase(piece) == 'p';
            boolean isCapture = captured != '.';
            boolean isCastling = (piece == 'K' || piece == 'k') && Math.abs(move.from - move.to) == 2;
            boolean isPromotion = move.promotion != 0;

            if (isCastling) {
                return move.to > move.from ? "O-O" : "O-O-O";
            }

            StringBuilder san = new StringBuilder();
            if (!isPawn) {
                san.append(Character.toUpperCase(piece));
                // Disambiguation
                List<Move> samePieceMoves = generateLegalMoves().stream()
                        .filter(m -> squares[m.from] == piece && m.to == move.to && !m.equals(move))
                        .toList();
                if (!samePieceMoves.isEmpty()) {
                    boolean sameFile = samePieceMoves.stream().anyMatch(m -> m.from % 8 == move.from % 8);
                    boolean sameRank = samePieceMoves.stream().anyMatch(m -> m.from / 8 == move.from / 8);
                    if (!sameFile) san.append(indexToSquare(move.from).charAt(0));
                    else if (!sameRank) san.append(indexToSquare(move.from).charAt(1));
                    else san.append(indexToSquare(move.from));
                }
            } else if (isCapture) {
                san.append(indexToSquare(move.from).charAt(0));
            }

            if (isCapture) san.append('x');
            san.append(indexToSquare(move.to));

            if (isPromotion) {
                san.append('=').append(Character.toUpperCase(move.promotion));
            }

            // Check for check/checkmate would require making the move first
            // Simplified - not implementing full check detection for SAN

            return san.toString();
        }

        public List<Move> generateLegalMoves() {
            List<Move> moves = generatePseudoLegalMoves();
            return moves.stream().filter(this::isLegalAfterMove).toList();
        }

        private List<Move> generatePseudoLegalMoves() {
            List<Move> moves = new ArrayList<>();
            for (int i = 0; i < 64; i++) {
                char piece = squares[i];
                if (piece == '.') continue;
                if (whiteToMove != Character.isUpperCase(piece)) continue;

                moves.addAll(generatePieceMoves(i, piece));
            }
            return moves;
        }

        private List<Move> generatePieceMoves(int from, char piece) {
            List<Move> moves = new ArrayList<>();
            char lower = Character.toLowerCase(piece);
            int direction = whiteToMove ? 1 : -1;
            int pawnStartRank = whiteToMove ? 1 : 6;
            int pawnPromotionRank = whiteToMove ? 7 : 0;

            switch (lower) {
                case 'p': // Pawn
                    // Forward move
                    int oneStep = from + 8 * direction;
                    if (isValid(oneStep) && squares[oneStep] == '.') {
                        if (oneStep / 8 == pawnPromotionRank) {
                            for (char promo : new char[]{'q','r','b','n'}) {
                                moves.add(new Move(from, oneStep, promo));
                            }
                        } else {
                            moves.add(new Move(from, oneStep, 0));
                            // Double step
                            int twoStep = from + 16 * direction;
                            if (from / 8 == pawnStartRank && squares[twoStep] == '.') {
                                moves.add(new Move(from, twoStep, 0));
                            }
                        }
                    }
                    // Captures
                    for (int fileOffset : new int[]{-1, 1}) {
                        int targetFile = from % 8 + fileOffset;
                        int targetRank = from / 8 + direction;
                        if (targetFile >= 0 && targetFile < 8 && targetRank >= 0 && targetRank < 8) {
                            int target = targetRank * 8 + targetFile;
                            if (squares[target] != '.' && isOpponentPiece(squares[target])) {
                                if (targetRank == pawnPromotionRank) {
                                    for (char promo : new char[]{'q','r','b','n'}) {
                                        moves.add(new Move(from, target, promo));
                                    }
                                } else {
                                    moves.add(new Move(from, target, 0));
                                }
                            }
                            // En passant
                            if (target == squareToIndex(enPassantSquare)) {
                                moves.add(new Move(from, target, 0));
                            }
                        }
                    }
                    break;
                case 'n': // Knight
                    for (int[] d : KNIGHT_MOVES) {
                        int to = from + d[0] * 8 + d[1];
                        if (isValidKnightMove(from, to) && (squares[to] == '.' || isOpponentPiece(squares[to]))) {
                            moves.add(new Move(from, to, 0));
                        }
                    }
                    break;
                case 'b': // Bishop
                    moves.addAll(generateSlidingMoves(from, BISHOP_DIRS));
                    break;
                case 'r': // Rook
                    moves.addAll(generateSlidingMoves(from, ROOK_DIRS));
                    break;
                case 'q': // Queen
                    moves.addAll(generateSlidingMoves(from, QUEEN_DIRS));
                    break;
                case 'k': // King
                    for (int[] d : KING_MOVES) {
                        int to = from + d[0] * 8 + d[1];
                        if (isValidKingMove(from, to) && (squares[to] == '.' || isOpponentPiece(squares[to]))) {
                            moves.add(new Move(from, to, 0));
                        }
                    }
                    // Castling
                    if (!isInCheck()) {
                        if (whiteToMove) {
                            if (castlingRights.contains("K") && squares[5] == '.' && squares[6] == '.'
                                    && !isSquareAttacked(4) && !isSquareAttacked(5) && !isSquareAttacked(6)) {
                                moves.add(new Move(4, 6, 0));
                            }
                            if (castlingRights.contains("Q") && squares[3] == '.' && squares[2] == '.' && squares[1] == '.'
                                    && !isSquareAttacked(4) && !isSquareAttacked(3) && !isSquareAttacked(2)) {
                                moves.add(new Move(4, 2, 0));
                            }
                        } else {
                            if (castlingRights.contains("k") && squares[61] == '.' && squares[62] == '.'
                                    && !isSquareAttacked(60) && !isSquareAttacked(61) && !isSquareAttacked(62)) {
                                moves.add(new Move(60, 62, 0));
                            }
                            if (castlingRights.contains("q") && squares[59] == '.' && squares[58] == '.' && squares[57] == '.'
                                    && !isSquareAttacked(60) && !isSquareAttacked(59) && !isSquareAttacked(58)) {
                                moves.add(new Move(60, 58, 0));
                            }
                        }
                    }
                    break;
            }
            return moves;
        }

        private List<Move> generateSlidingMoves(int from, int[][] dirs) {
            List<Move> moves = new ArrayList<>();
            for (int[] d : dirs) {
                int to = from + d[0] * 8 + d[1];
                while (isValid(to) && isValidSlide(from, to, d)) {
                    if (squares[to] == '.') {
                        moves.add(new Move(from, to, 0));
                    } else if (isOpponentPiece(squares[to])) {
                        moves.add(new Move(from, to, 0));
                        break;
                    } else {
                        break;
                    }
                    to += d[0] * 8 + d[1];
                }
            }
            return moves;
        }

        private boolean isValidSlide(int from, int to, int[] dir) {
            int fromRank = from / 8, fromFile = from % 8;
            int toRank = to / 8, toFile = to % 8;
            int expectedRank = fromRank + dir[0];
            int expectedFile = fromFile + dir[1];
            return toRank == expectedRank && toFile == expectedFile;
        }

        private boolean isValidKnightMove(int from, int to) {
            int fromRank = from / 8, fromFile = from % 8;
            int toRank = to / 8, toFile = to % 8;
            int dr = Math.abs(toRank - fromRank);
            int df = Math.abs(toFile - fromFile);
            return (dr == 2 && df == 1) || (dr == 1 && df == 2);
        }

        private boolean isValidKingMove(int from, int to) {
            int fromRank = from / 8, fromFile = from % 8;
            int toRank = to / 8, toFile = to % 8;
            return Math.abs(toRank - fromRank) <= 1 && Math.abs(toFile - fromFile) <= 1;
        }

        private boolean isValid(int index) {
            return index >= 0 && index < 64;
        }

        private boolean isOpponentPiece(char piece) {
            return whiteToMove ? Character.isLowerCase(piece) : Character.isUpperCase(piece);
        }

        public boolean isInCheck() {
            int kingIndex = findKing(whiteToMove);
            return isSquareAttacked(kingIndex);
        }

        private int findKing(boolean white) {
            char king = white ? 'K' : 'k';
            for (int i = 0; i < 64; i++) {
                if (squares[i] == king) return i;
            }
            return -1;
        }

        private boolean isSquareAttacked(int square) {
            // Check pawn attacks
            int pawnDir = whiteToMove ? -1 : 1;
            for (int fileOffset : new int[]{-1, 1}) {
                int targetFile = square % 8 + fileOffset;
                int targetRank = square / 8 + pawnDir;
                if (targetFile >= 0 && targetFile < 8 && targetRank >= 0 && targetRank < 8) {
                    int attacker = targetRank * 8 + targetFile;
                    char piece = squares[attacker];
                    if (piece != '.' && ((whiteToMove && piece == 'p') || (!whiteToMove && piece == 'P'))) {
                        return true;
                    }
                }
            }

            // Check knight attacks
            for (int[] d : KNIGHT_MOVES) {
                int attacker = square + d[0] * 8 + d[1];
                if (isValid(attacker) && isValidKnightMove(attacker, square)) {
                    char piece = squares[attacker];
                    if (piece != '.' && ((whiteToMove && piece == 'n') || (!whiteToMove && piece == 'N'))) {
                        return true;
                    }
                }
            }

            // Check sliding attacks
            for (int[] dir : QUEEN_DIRS) {
                int attacker = square + dir[0] * 8 + dir[1];
                while (isValid(attacker) && isValidSlide(attacker, square, dir)) {
                    char piece = squares[attacker];
                    if (piece != '.') {
                        boolean isWhiteAttacker = Character.isUpperCase(piece);
                        char lower = Character.toLowerCase(piece);
                        if ((whiteToMove && !isWhiteAttacker) || (!whiteToMove && isWhiteAttacker)) {
                            if (lower == 'q' || lower == 'r' || lower == 'b' ||
                                (lower == 'k' && Math.abs(attacker - square) <= 9)) {
                                return true;
                            }
                        }
                        break;
                    }
                    attacker += dir[0] * 8 + dir[1];
                }
            }

            return false;
        }

        private boolean isLegalAfterMove(Move move) {
            // Make move, check if king is in check, undo
            Board copy = copyBoard();
            copy.makeMove(move);
            return !copy.isInCheck();
        }

        private Board copyBoard() {
            Board copy = new Board(toFen());
            copy.positionHistory.putAll(this.positionHistory);
            return copy;
        }

        public boolean isCheckmate() {
            return isInCheck() && generateLegalMoves().isEmpty();
        }

        public boolean isStalemate() {
            return !isInCheck() && generateLegalMoves().isEmpty();
        }

        public boolean isInsufficientMaterial() {
            int whitePieces = 0, blackPieces = 0;
            boolean whiteHasMinor = false, blackHasMinor = false;
            for (char piece : squares) {
                if (piece == '.') continue;
                if (Character.isUpperCase(piece)) {
                    whitePieces++;
                    if (piece == 'N' || piece == 'B') whiteHasMinor = true;
                } else {
                    blackPieces++;
                    if (piece == 'n' || piece == 'b') blackHasMinor = true;
                }
            }
            // K vs K, K+N vs K, K+B vs K
            return (whitePieces == 1 && blackPieces == 1) ||
                   (whitePieces == 2 && blackPieces == 1 && whiteHasMinor) ||
                   (whitePieces == 1 && blackPieces == 2 && blackHasMinor);
        }

        public boolean isFiftyMoveRule() {
            return halfmoveClock >= 100;
        }

        public boolean isThreefoldRepetition() {
            String posKey = getPositionKey();
            return positionHistory.getOrDefault(posKey, 0) >= 3;
        }

        private String getPositionKey() {
            return toFen().split(" ")[0] + " " + (whiteToMove ? "w" : "b") + " " + castlingRights + " " + enPassantSquare;
        }
    }

    static class Move {
        final int from;
        final int to;
        final char promotion;

        Move(int from, int to, char promotion) {
            this.from = from;
            this.to = to;
            this.promotion = promotion;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Move)) return false;
            Move move = (Move) o;
            return from == move.from && to == move.to && promotion == move.promotion;
        }

        @Override
        public int hashCode() {
            return Objects.hash(from, to, promotion);
        }
    }
}