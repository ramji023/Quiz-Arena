import User from "./User";
import { v4 as uuidv4 } from "uuid";
import { ERROR, JOINED_PLAYER, PLAYER_JOIN } from "./events";
import { sendJson, simplifyPlayer } from "./utils/helperFn";
import { PlayersData, Quiz, QuizData } from "./types";
export default class Game {
  gameId: string;
  themeId: string;
  host: User;
  quizData: Quiz | null;
  currentQuestionIndex: number | null;
  tik_tik: number;
  players: Map<string, User>;
  questionTimer : NodeJS.Timeout | null;
  hostedQuizId : string | null;
  gameStatus :  "waiting" | "ready" | "start" | "end"
  hostDisconnected: boolean;
  hostReconnectTimeout: NodeJS.Timeout | null;
  resultsSaved: boolean; // results written to the database (only once)
  onFinished: (() => void) | null; // set by GameManager to clean up memory
  //when host initialize a game
  constructor(host: User, themeId: string) {
    this.gameId = uuidv4();
    this.host = host;
    this.quizData = null;
    this.currentQuestionIndex = 0;
    this.tik_tik = 10;
    this.players = new Map();
    this.themeId = themeId;
    this.questionTimer = null;
    this.hostedQuizId = null;
    this.gameStatus = "waiting";
    this.hostDisconnected = false;
    this.hostReconnectTimeout = null;
    this.resultsSaved = false;
    this.onFinished = null;
  }

  // the question players may answer right now (the last one sent)
  currentQuestionId(): string | null {
    if (!this.quizData || !this.currentQuestionIndex) return null;
    return (
      this.quizData.questions[this.currentQuestionIndex - 1]?.questionId ?? null
    );
  }

  // add player in Game object
  addPlayer(player: User) {
    //first check if user is already join the game or not
    const existedPlayer = this.players.get(player.id);
    console.log("existed player : ", existedPlayer);
    if (existedPlayer) {
      existedPlayer.socket.send(
        sendJson(ERROR, "You already joined this game")
      ); // if player is already join the game
    } else {
      this.players.set(player.id, player); // if not joined then add
      //send player data to that player
      const response = sendJson(PLAYER_JOIN, "player auth passed", {
        userId: player.id,
        role:player.type,
        fullName: player.fullName,
        gameId: this.gameId,
        themeId: this.themeId,
        duration : this.tik_tik,
        gameStatus : this.gameStatus
      });
      console.log("response send to player :" ,response)
      // send data if new player added in game
      player.socket.send(response);

      // now brodcast the message that new player has joined
      // send all the players data
      const players = simplifyPlayer(this.players);
      const data = sendJson(JOINED_PLAYER, "all joined players data", {
        playerJoined: players,
      });
      this.broadcasting(data);
    }
  }

  // broadcasting message to all the players and hosts
  broadcasting(data: any) {
    this.players.forEach((player) => {
      player.socket.send(data);
    });
    this.host.socket.send(data);
  }
}
