import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { Message, MessageType } from './entities/message.entity';

export interface PaginatedMessages {
  messages: Message[];
  hasMore: boolean;
  nextCursor: string | null;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    @InjectRepository(Message)
    private readonly messagesRepository: Repository<Message>,
  ) {}

  /**
   * Save a new message to the database.
   */
  async saveMessage(data: {
    roomId: string;
    senderId: string | null;
    content: string;
    type?: MessageType;
  }): Promise<Message> {
    const message = this.messagesRepository.create({
      roomId: data.roomId,
      senderId: data.senderId,
      content: data.content,
      type: data.type || MessageType.TEXT,
    });

    const saved = await this.messagesRepository.save(message);

    // Re-fetch with sender relation for broadcasting
    const result = await this.messagesRepository.findOne({
      where: { id: saved.id },
      relations: { sender: true },
    });
    return result!;
  }

  /**
   * Get messages with cursor-based pagination.
   * Returns messages BEFORE the cursor (older messages).
   */
  async getMessages(
    roomId: string,
    cursor?: string, // ISO date string of the last message seen
    limit: number = 50,
  ): Promise<PaginatedMessages> {
    const queryBuilder = this.messagesRepository
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.sender', 'sender')
      .where('message.roomId = :roomId', { roomId })
      .orderBy('message.createdAt', 'DESC')
      .take(limit + 1); // Fetch one extra to check if there are more

    if (cursor) {
      queryBuilder.andWhere('message.createdAt < :cursor', {
        cursor: new Date(cursor),
      });
    }

    const messages = await queryBuilder.getMany();

    const hasMore = messages.length > limit;
    if (hasMore) {
      messages.pop(); // Remove the extra one
    }

    return {
      messages: messages.reverse(), // Return in chronological order
      hasMore,
      nextCursor: hasMore
        ? messages[0]?.createdAt?.toISOString()
        : null,
    };
  }

  /**
   * Edit a message.
   */
  async editMessage(
    messageId: string,
    senderId: string,
    newContent: string,
  ): Promise<Message | null> {
    const message = await this.messagesRepository.findOne({
      where: { id: messageId, senderId },
    });

    if (!message) return null;

    message.content = newContent;
    message.editedAt = new Date();

    return this.messagesRepository.save(message);
  }

  /**
   * Delete a message (soft or hard).
   */
  async deleteMessage(messageId: string, senderId: string): Promise<boolean> {
    const result = await this.messagesRepository.delete({
      id: messageId,
      senderId,
    });
    return (result.affected ?? 0) > 0;
  }
}
