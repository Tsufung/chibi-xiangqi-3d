import { SideColor, XIANGQI_UNITS, XIANGQI_VALUES, XiangqiType } from '../data/dynasties';

export const XQ_ROWS = 10; // 0..4 = Black (Top), 5..9 = Red (Bottom)
export const XQ_COLS = 9;  // 0..8

export interface BoardCoord {
  r: number;
  c: number;
}

export interface XiangqiPiece {
  type: XiangqiType;
  color: SideColor;
}

export interface XiangqiMove {
  from: BoardCoord;
  to: BoardCoord;
  isCapture?: boolean;
  screenCoord?: BoardCoord; // For Cannon capture (the Ngòi Pháo jumped over!)
}

export interface XiangqiMoveResult {
  piece: XiangqiPiece;
  captured: XiangqiPiece | null;
  move: XiangqiMove;
  notation: string;
  inCheck: boolean;
  isGameOver: boolean; // In Xiangqi, 0 legal moves (whether Checkmated or Trapped/Khốn Bí) = Defeat!
}

interface SavedXiangqiState {
  board: (XiangqiPiece | null)[][];
  turn: SideColor;
  moveHistoryText: string[];
}

export class XiangqiEngine {
  public board: (XiangqiPiece | null)[][] = [];
  public turn: SideColor = 'r';
  public moveHistoryText: string[] = [];
  private history: SavedXiangqiState[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.board = Array.from({ length: XQ_ROWS }, () =>
      Array<XiangqiPiece | null>(XQ_COLS).fill(null)
    );

    const backRow: XiangqiType[] = ['r', 'h', 'e', 'a', 'k', 'a', 'e', 'h', 'r'];
    for (let c = 0; c < XQ_COLS; c++) {
      this.board[0][c] = { type: backRow[c], color: 'b' };
      this.board[9][c] = { type: backRow[c], color: 'r' };
    }

    // Cannons (Pháo)
    this.board[2][1] = { type: 'c', color: 'b' };
    this.board[2][7] = { type: 'c', color: 'b' };
    this.board[7][1] = { type: 'c', color: 'r' };
    this.board[7][7] = { type: 'c', color: 'r' };

    // Pawns / Soldiers (Tốt / Binh)
    for (let c = 0; c < XQ_COLS; c += 2) {
      this.board[3][c] = { type: 'p', color: 'b' };
      this.board[6][c] = { type: 'p', color: 'r' };
    }

    this.turn = 'r';
    this.moveHistoryText = [];
    this.history = [];
  }

  public get historyLength(): number {
    return this.history.length;
  }

  private cloneBoard(b: (XiangqiPiece | null)[][]): (XiangqiPiece | null)[][] {
    return b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  }

  private inBounds(r: number, c: number): boolean {
    return r >= 0 && r < XQ_ROWS && c >= 0 && c < XQ_COLS;
  }

  private inPalace(r: number, c: number, color: SideColor): boolean {
    if (c < 3 || c > 5) return false;
    return color === 'r' ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
  }

  public hasCrossedRiver(r: number, color: SideColor): boolean {
    return color === 'r' ? r <= 4 : r >= 5;
  }

  public findGeneral(
    color: SideColor,
    board: (XiangqiPiece | null)[][] = this.board
  ): BoardCoord | null {
    const rStart = color === 'r' ? 7 : 0;
    const rEnd = color === 'r' ? 9 : 2;
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = 3; c <= 5; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === color) return { r, c };
      }
    }
    return null;
  }

  /**
   * Lộ Mặt Tướng (Flying General Rule):
   * Red & Black Generals cannot face each other on the same column without an intervening piece.
   */
  public areGeneralsFacing(board: (XiangqiPiece | null)[][]): boolean {
    const redK = this.findGeneral('r', board);
    const blkK = this.findGeneral('b', board);
    if (!redK || !blkK || redK.c !== blkK.c) return false;
    for (let r = blkK.r + 1; r < redK.r; r++) {
      if (board[r][redK.c] !== null) return false;
    }
    return true;
  }

  public getPseudoMoves(
    r: number,
    c: number,
    board: (XiangqiPiece | null)[][] = this.board
  ): XiangqiMove[] {
    const piece = board[r][c];
    if (!piece) return [];
    const { type, color } = piece;
    const moves: XiangqiMove[] = [];

    const pushIfValid = (tr: number, tc: number, screenCoord?: BoardCoord): void => {
      if (!this.inBounds(tr, tc)) return;
      const dest = board[tr][tc];
      if (!dest) {
        moves.push({ from: { r, c }, to: { r: tr, c: tc }, isCapture: false });
      } else if (dest.color !== color) {
        moves.push({ from: { r, c }, to: { r: tr, c: tc }, isCapture: true, screenCoord });
      }
    };

    if (type === 'k') {
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        const tr = r + dr;
        const tc = c + dc;
        if (this.inPalace(tr, tc, color)) pushIfValid(tr, tc);
      }
    } else if (type === 'a') {
      const dirs = [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ];
      for (const [dr, dc] of dirs) {
        const tr = r + dr;
        const tc = c + dc;
        if (this.inPalace(tr, tc, color)) pushIfValid(tr, tc);
      }
    } else if (type === 'e') {
      const dirs = [
        [-2, -2],
        [-2, 2],
        [2, -2],
        [2, 2],
      ];
      for (const [dr, dc] of dirs) {
        const tr = r + dr;
        const tc = c + dc;
        if (!this.inBounds(tr, tc)) continue;
        // Elephants cannot cross the river!
        if (color === 'r' && tr < 5) continue;
        if (color === 'b' && tr > 4) continue;
        // Cản Mắt Tượng (Elephant eye check)
        if (board[r + dr / 2][c + dc / 2] !== null) continue;
        pushIfValid(tr, tc);
      }
    } else if (type === 'h') {
      // Mã đi chữ Nhật + Cản Chân Mã (Hobbling the Horse's Leg)
      const jumps: Array<[number, number, number, number]> = [
        [-2, -1, -1, 0],
        [-2, 1, -1, 0],
        [2, -1, 1, 0],
        [2, 1, 1, 0],
        [-1, -2, 0, -1],
        [1, -2, 0, -1],
        [-1, 2, 0, 1],
        [1, 2, 0, 1],
      ];
      for (const [dr, dc, legR, legC] of jumps) {
        const lr = r + legR;
        const lc = c + legC;
        if (!this.inBounds(lr, lc) || board[lr][lc] !== null) continue;
        pushIfValid(r + dr, c + dc);
      }
    } else if (type === 'r') {
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        let tr = r + dr;
        let tc = c + dc;
        while (this.inBounds(tr, tc)) {
          const cell = board[tr][tc];
          if (!cell) {
            moves.push({ from: { r, c }, to: { r: tr, c: tc }, isCapture: false });
          } else {
            if (cell.color !== color) {
              moves.push({ from: { r, c }, to: { r: tr, c: tc }, isCapture: true });
            }
            break;
          }
          tr += dr;
          tc += dc;
        }
      }
    } else if (type === 'c') {
      // Pháo: Move orthogonally freely BEFORE screen; capture ONLY by jumping over 1 screen piece!
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        let tr = r + dr;
        let tc = c + dc;
        let screen: BoardCoord | null = null;
        while (this.inBounds(tr, tc)) {
          const cell = board[tr][tc];
          if (!screen) {
            if (!cell) {
              moves.push({ from: { r, c }, to: { r: tr, c: tc }, isCapture: false });
            } else {
              screen = { r: tr, c: tc };
            }
          } else if (cell) {
            if (cell.color !== color) {
              moves.push({
                from: { r, c },
                to: { r: tr, c: tc },
                isCapture: true,
                screenCoord: screen,
              });
            }
            break;
          }
          tr += dr;
          tc += dc;
        }
      }
    } else if (type === 'p') {
      const fwd = color === 'r' ? -1 : 1;
      pushIfValid(r + fwd, c);
      if (this.hasCrossedRiver(r, color)) {
        pushIfValid(r, c - 1);
        pushIfValid(r, c + 1);
      }
    }

    return moves;
  }

  public applyMoveToBoard(
    board: (XiangqiPiece | null)[][],
    move: XiangqiMove
  ): (XiangqiPiece | null)[][] {
    const next = this.cloneBoard(board);
    next[move.to.r][move.to.c] = next[move.from.r][move.from.c];
    next[move.from.r][move.from.c] = null;
    return next;
  }

  public isSquareAttacked(
    tr: number,
    tc: number,
    byColor: SideColor,
    board: (XiangqiPiece | null)[][] = this.board
  ): boolean {
    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        const p = board[r][c];
        if (!p || p.color !== byColor) continue;
        const pseudo = this.getPseudoMoves(r, c, board);
        for (const m of pseudo) {
          if (m.to.r === tr && m.to.c === tc) return true;
        }
      }
    }
    return false;
  }

  public isInCheck(
    color: SideColor,
    board: (XiangqiPiece | null)[][] = this.board
  ): boolean {
    if (this.areGeneralsFacing(board)) return true;
    const gen = this.findGeneral(color, board);
    if (!gen) return true;
    const enemy: SideColor = color === 'r' ? 'b' : 'r';
    return this.isSquareAttacked(gen.r, gen.c, enemy, board);
  }

  public getLegalMoves(
    color: SideColor = this.turn,
    board: (XiangqiPiece | null)[][] = this.board
  ): XiangqiMove[] {
    const legal: XiangqiMove[] = [];
    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        const p = board[r][c];
        if (!p || p.color !== color) continue;
        const pseudo = this.getPseudoMoves(r, c, board);
        for (const m of pseudo) {
          const nextBoard = this.applyMoveToBoard(board, m);
          if (!this.isInCheck(color, nextBoard)) {
            legal.push(m);
          }
        }
      }
    }
    return legal;
  }

  private formatVietnameseMove(piece: XiangqiPiece, move: XiangqiMove, check: boolean): string {
    const tag = XIANGQI_UNITS[piece.type].viTag;
    const fromCol = piece.color === 'r' ? 9 - move.from.c : move.from.c + 1;
    const toCol = piece.color === 'r' ? 9 - move.to.c : move.to.c + 1;
    let action = 'bình';
    let targetNum = toCol;
    if (move.to.r !== move.from.r) {
      const advancing =
        (piece.color === 'r' && move.to.r < move.from.r) ||
        (piece.color === 'b' && move.to.r > move.from.r);
      action = advancing ? 'tấn' : 'thoái';
      if (piece.type === 'r' || piece.type === 'c' || piece.type === 'p' || piece.type === 'k') {
        targetNum = Math.abs(move.to.r - move.from.r);
      }
    }
    return `${tag} ${fromCol} ${action} ${targetNum}${check ? '+' : ''}`;
  }

  public makeMove(move: XiangqiMove): XiangqiMoveResult {
    this.history.push({
      board: this.cloneBoard(this.board),
      turn: this.turn,
      moveHistoryText: [...this.moveHistoryText],
    });

    const piece = { ...this.board[move.from.r][move.from.c]! };
    const capCell = this.board[move.to.r][move.to.c];
    const captured = capCell ? { ...capCell } : null;

    this.board = this.applyMoveToBoard(this.board, move);
    this.turn = this.turn === 'r' ? 'b' : 'r';

    const nextLegal = this.getLegalMoves(this.turn);
    const inCheck = this.isInCheck(this.turn);
    const isGameOver = nextLegal.length === 0;

    const notation = this.formatVietnameseMove(piece, move, inCheck);
    this.moveHistoryText.push(notation);

    return { piece, captured, move, notation, inCheck, isGameOver };
  }

  public undo(): boolean {
    const prev = this.history.pop();
    if (!prev) return false;
    this.board = prev.board;
    this.turn = prev.turn;
    this.moveHistoryText = prev.moveHistoryText;
    return true;
  }

  public countSurvivingBonus(color: SideColor): number {
    const map: Record<XiangqiType, number> = { k: 0, r: 80, c: 45, h: 40, e: 20, a: 20, p: 12 };
    let total = 0;
    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        const p = this.board[r][c];
        if (p && p.color === color) total += map[p.type];
      }
    }
    return total;
  }

  // ==================== DISCIPLINED XIANGQI AI (QUIESCENCE + MVV-LVA) ====================
  private isPawnAttackingSquare(
    board: (XiangqiPiece | null)[][],
    r: number,
    c: number,
    attackerColor: SideColor
  ): boolean {
    const backStep = attackerColor === 'r' ? r + 1 : r - 1;
    if (this.inBounds(backStep, c)) {
      const p = board[backStep][c];
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }
    if (this.hasCrossedRiver(r, attackerColor)) {
      for (const dc of [-1, 1]) {
        if (this.inBounds(r, c + dc)) {
          const p = board[r][c + dc];
          if (p && p.color === attackerColor && p.type === 'p') return true;
        }
      }
    }
    return false;
  }

  private evaluateBoard(board: (XiangqiPiece | null)[][]): number {
    let score = 0;
    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        const p = board[r][c];
        if (!p) continue;
        const relRow = p.color === 'r' ? r : 9 - r; // 0 = deep in enemy camp, 9 = own back rank
        const centerColBonus = (4 - Math.abs(4 - c)) * 6;
        let bonus = 0;

        if (p.type === 'p') {
          if (relRow <= 4) {
            // Crossed-River Pawn in Xiangqi becomes almost half a Horse!
            bonus += 95 + (4 - relRow) * 14 + centerColBonus * 2;
          } else {
            bonus += (6 - relRow) * 8;
          }
        } else if (p.type === 'h') {
          bonus += centerColBonus * 2 + (relRow <= 5 ? 26 : 0) - (relRow === 9 ? 16 : 0);
        } else if (p.type === 'c') {
          // Central Cannon (Pháo đầu) & river control
          bonus += (c === 4 ? 32 : centerColBonus);
        } else if (p.type === 'r') {
          // Chariot on open / river / throat ranks
          bonus += (relRow <= 5 ? 28 : 0) + (c === 3 || c === 5 ? 14 : 0) - (relRow === 9 && (c === 0 || c === 8) ? 20 : 0);
        } else if (p.type === 'a' || p.type === 'e') {
          // Central linked Advisor/Elephant guard bonus
          if (c === 4) bonus += 24;
        } else if (p.type === 'k') {
          if (relRow === 9 && c === 4) bonus += 24;
        }

        // Penalize leaving major pieces (Xe/Pháo/Mã) exposed to an enemy Tốt ("không đánh láo")
        if (p.type === 'r' || p.type === 'c' || p.type === 'h') {
          const enemy: SideColor = p.color === 'r' ? 'b' : 'r';
          if (this.isPawnAttackingSquare(board, r, c, enemy)) {
            bonus -= Math.round(XIANGQI_VALUES[p.type] * 0.44);
          }
        }

        const val = XIANGQI_VALUES[p.type] + bonus;
        score += p.color === 'r' ? val : -val;
      }
    }
    return score;
  }

  private scoreMoveOrder(m: XiangqiMove, board: (XiangqiPiece | null)[][]): number {
    const att = board[m.from.r][m.from.c];
    if (!att) return 0;
    let s = 0;
    if (m.isCapture) {
      const vic = board[m.to.r][m.to.c];
      const vVal = vic ? XIANGQI_VALUES[vic.type] : 110;
      const aVal = XIANGQI_VALUES[att.type];
      s += vVal * 10 - aVal;
      const enemy: SideColor = att.color === 'r' ? 'b' : 'r';
      if (aVal > vVal && this.isPawnAttackingSquare(board, m.to.r, m.to.c, enemy)) {
        s -= (aVal - vVal) * 12;
      }
    } else {
      if (att.type === 'c' && m.to.c === 4) s += 35; // Pháo đầu opening!
      if (att.type === 'h' && (m.to.c === 2 || m.to.c === 6)) s += 28; // Mã nhập cung / bình phong mã!
    }
    return s;
  }

  private quiesce(
    board: (XiangqiPiece | null)[][],
    alpha: number,
    beta: number,
    isRedTurn: boolean,
    qDepth = 3
  ): number {
    const standPat = this.evaluateBoard(board);
    if (qDepth <= 0) return standPat;

    const color: SideColor = isRedTurn ? 'r' : 'b';
    if (isRedTurn) {
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    } else {
      if (standPat <= alpha) return alpha;
      if (standPat < beta) beta = standPat;
    }

    const captures = this.getLegalMoves(color, board).filter((m) => m.isCapture);
    if (captures.length === 0) return standPat;
    captures.sort((a, b) => this.scoreMoveOrder(b, board) - this.scoreMoveOrder(a, board));

    if (isRedTurn) {
      for (const m of captures) {
        const nextB = this.applyMoveToBoard(board, m);
        const sc = this.quiesce(nextB, alpha, beta, false, qDepth - 1);
        if (sc >= beta) return beta;
        if (sc > alpha) alpha = sc;
      }
      return alpha;
    } else {
      for (const m of captures) {
        const nextB = this.applyMoveToBoard(board, m);
        const sc = this.quiesce(nextB, alpha, beta, true, qDepth - 1);
        if (sc <= alpha) return alpha;
        if (sc < beta) beta = sc;
      }
      return beta;
    }
  }

  private minimax(
    board: (XiangqiPiece | null)[][],
    depth: number,
    alpha: number,
    beta: number,
    isRedTurn: boolean
  ): number {
    const color: SideColor = isRedTurn ? 'r' : 'b';
    const moves = this.getLegalMoves(color, board);
    if (moves.length === 0) {
      // In Xiangqi, 0 legal moves = immediate defeat for side to move!
      return isRedTurn ? -99999 - depth : 99999 + depth;
    }
    if (depth === 0) {
      return this.quiesce(board, alpha, beta, isRedTurn, 3);
    }

    moves.sort((a, b) => this.scoreMoveOrder(b, board) - this.scoreMoveOrder(a, board));

    if (isRedTurn) {
      let maxEval = -Infinity;
      for (const m of moves) {
        const nextB = this.applyMoveToBoard(board, m);
        const ev = this.minimax(nextB, depth - 1, alpha, beta, false);
        if (ev > maxEval) maxEval = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const m of moves) {
        const nextB = this.applyMoveToBoard(board, m);
        const ev = this.minimax(nextB, depth - 1, alpha, beta, true);
        if (ev < minEval) minEval = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  public getBestAIMove(
    depth = 2,
    aiColor: SideColor = 'b',
    toleranceCp = 20
  ): XiangqiMove | null {
    const moves = this.getLegalMoves(aiColor, this.board);
    if (moves.length === 0) return null;
    moves.sort((a, b) => this.scoreMoveOrder(b, this.board) - this.scoreMoveOrder(a, this.board));

    const isRed = aiColor === 'r';
    const searchDepth = Math.max(1, depth);
    const scored: { move: XiangqiMove; val: number }[] = [];

    for (const m of moves) {
      const nextB = this.applyMoveToBoard(this.board, m);
      const val = this.minimax(nextB, searchDepth - 1, -Infinity, Infinity, !isRed);
      scored.push({ move: m, val });
    }

    scored.sort((a, b) => (isRed ? b.val - a.val : a.val - b.val));
    const bestVal = scored[0].val;

    // Pick among tactically safe moves within toleranceCp — never throws Xe/Pháo/Mã away!
    const safePool = scored.filter((item) =>
      isRed ? bestVal - item.val <= toleranceCp : item.val - bestVal <= toleranceCp
    );
    const topSlice = safePool.slice(0, toleranceCp > 40 ? 4 : 2);
    return topSlice[Math.floor(Math.random() * topSlice.length)].move;
  }
}
