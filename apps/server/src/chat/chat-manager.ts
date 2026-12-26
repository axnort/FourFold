import {
  CHAT_MAX_HISTORY,
  CHAT_MAX_LENGTH,
  type ChatMessage,
} from '@card-room/shared';
import { nanoid } from 'nanoid';

export class ChatManager {
  private messagesByRoom = new Map<string, ChatMessage[]>();

  getHistory(roomCode: string): ChatMessage[] {
    return this.messagesByRoom.get(roomCode) ?? [];
  }

  addUserMessage(params: {
    roomCode: string;
    senderId: string;
    senderName: string;
    senderInitials: string;
    senderColor: string;
    text: string;
  }): ChatMessage {
    const sanitizedText = params.text.trim().slice(0, CHAT_MAX_LENGTH);
    const message: ChatMessage = {
      id: nanoid(12),
      roomCode: params.roomCode,
      type: 'user',
      senderId: params.senderId,
      senderName: params.senderName,
      senderInitials: params.senderInitials,
      senderColor: params.senderColor,
      text: sanitizedText,
      timestamp: Date.now(),
    };
    this.append(params.roomCode, message);
    return message;
  }

  addSystemMessage(roomCode: string, text: string): ChatMessage {
    const message: ChatMessage = {
      id: nanoid(12),
      roomCode,
      type: 'system',
      text,
      timestamp: Date.now(),
    };
    this.append(roomCode, message);
    return message;
  }

  deleteRoom(roomCode: string): void {
    this.messagesByRoom.delete(roomCode);
  }

  private append(roomCode: string, message: ChatMessage): void {
    const list = this.messagesByRoom.get(roomCode) ?? [];
    list.push(message);
    if (list.length > CHAT_MAX_HISTORY) {
      list.splice(0, list.length - CHAT_MAX_HISTORY);
    }
    this.messagesByRoom.set(roomCode, list);
  }
}
