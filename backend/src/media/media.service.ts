import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { FileUploadedEvent } from '../events';

/**
 * S3-compatible Media Service.
 *
 * Uses presigned URLs for direct client-to-storage uploads.
 * The server never touches the file bytes — it only generates
 * signed URLs with time-limited permissions.
 *
 * Compatible with: AWS S3, Cloudflare R2, MinIO, Supabase Storage.
 *
 * Supabase migration: Replace this with Supabase Storage SDK calls.
 * The API surface (upload URL, download URL, delete) stays identical.
 */
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnUrl: string | null;

  // File size limits (in bytes)
  private readonly MAX_AVATAR_SIZE = 5 * 1024 * 1024;       // 5 MB
  private readonly MAX_IMAGE_SIZE = 10 * 1024 * 1024;       // 10 MB
  private readonly MAX_FILE_SIZE = 50 * 1024 * 1024;        // 50 MB
  private readonly MAX_VIDEO_SIZE = 200 * 1024 * 1024;      // 200 MB

  // Allowed MIME types
  private readonly ALLOWED_IMAGE_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
  ];

  private readonly ALLOWED_VIDEO_TYPES = [
    'video/mp4',
    'video/webm',
    'video/quicktime',
  ];

  private readonly ALLOWED_FILE_TYPES = [
    ...this.ALLOWED_IMAGE_TYPES,
    ...this.ALLOWED_VIDEO_TYPES,
    'application/pdf',
    'text/plain',
    'application/zip',
  ];

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.bucket = this.configService.get<string>('S3_BUCKET', 'cuple-media');
    this.cdnUrl = this.configService.get<string>('CDN_URL', '') || null;

    this.s3 = new S3Client({
      region: this.configService.get<string>('S3_REGION', 'auto'),
      endpoint: this.configService.get<string>('S3_ENDPOINT', ''),
      credentials: {
        accessKeyId: this.configService.get<string>('S3_ACCESS_KEY', ''),
        secretAccessKey: this.configService.get<string>('S3_SECRET_KEY', ''),
      },
      forcePathStyle: true, // Required for R2 and MinIO
    });
  }

  /**
   * Generate a presigned URL for the client to upload directly to S3.
   * Returns the upload URL and the final public URL of the file.
   */
  async getUploadUrl(
    userId: string,
    params: {
      fileName: string;
      contentType: string;
      category: 'avatar' | 'chat-image' | 'chat-file' | 'room-media';
      contentLength: number;
    },
  ): Promise<{
    uploadUrl: string;
    fileKey: string;
    publicUrl: string;
  }> {
    // Validate content type
    this.validateContentType(params.contentType, params.category);

    // Validate file size
    this.validateFileSize(params.contentLength, params.category);

    // Generate unique key: category/userId/timestamp-filename
    const sanitizedName = params.fileName
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 100);
    const timestamp = Date.now();
    const fileKey = `${params.category}/${userId}/${timestamp}-${sanitizedName}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: fileKey,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
      Metadata: {
        'uploaded-by': userId,
        'original-name': params.fileName,
      },
    });

    // Presigned URL valid for 15 minutes
    const uploadUrl = await getSignedUrl(this.s3, command, {
      expiresIn: 900,
    });

    const publicUrl = this.getPublicUrl(fileKey);

    this.logger.log(
      `Upload URL generated: ${params.category}/${sanitizedName} for user ${userId}`,
    );

    return { uploadUrl, fileKey, publicUrl };
  }

  /**
   * Confirm that an upload was completed (verify object exists).
   */
  async confirmUpload(
    userId: string,
    fileKey: string,
  ): Promise<{ verified: boolean; sizeBytes: number }> {
    try {
      const head = await this.s3.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: fileKey,
        }),
      );

      const sizeBytes = head.ContentLength || 0;

      // Emit event for analytics / notifications
      this.eventEmitter.emit('file.uploaded', new FileUploadedEvent(
        userId,
        fileKey,
        head.ContentType || 'unknown',
        sizeBytes,
      ));

      return { verified: true, sizeBytes };
    } catch {
      return { verified: false, sizeBytes: 0 };
    }
  }

  /**
   * Generate a presigned download URL (for private files).
   */
  async getDownloadUrl(fileKey: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: fileKey,
    });

    return getSignedUrl(this.s3, command, { expiresIn: 3600 }); // 1 hour
  }

  /**
   * Delete a file from storage.
   */
  async deleteFile(fileKey: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: fileKey,
      }),
    );
    this.logger.log(`File deleted: ${fileKey}`);
  }

  /**
   * Get the public/CDN URL for a file key.
   */
  getPublicUrl(fileKey: string): string {
    if (this.cdnUrl) {
      return `${this.cdnUrl}/${fileKey}`;
    }
    const endpoint = this.configService.get<string>('S3_ENDPOINT', '');
    return `${endpoint}/${this.bucket}/${fileKey}`;
  }

  // ──────────────────────────────────────────────────────────
  // Validation helpers
  // ──────────────────────────────────────────────────────────

  private validateContentType(
    contentType: string,
    category: string,
  ): void {
    if (category === 'avatar' || category === 'chat-image') {
      if (!this.ALLOWED_IMAGE_TYPES.includes(contentType)) {
        throw new BadRequestException(
          `Invalid image type. Allowed: ${this.ALLOWED_IMAGE_TYPES.join(', ')}`,
        );
      }
    } else if (category === 'room-media') {
      if (
        !this.ALLOWED_IMAGE_TYPES.includes(contentType) &&
        !this.ALLOWED_VIDEO_TYPES.includes(contentType)
      ) {
        throw new BadRequestException('Invalid media type for room media');
      }
    } else {
      if (!this.ALLOWED_FILE_TYPES.includes(contentType)) {
        throw new BadRequestException(
          `File type not allowed: ${contentType}`,
        );
      }
    }
  }

  private validateFileSize(sizeBytes: number, category: string): void {
    const limits: Record<string, number> = {
      avatar: this.MAX_AVATAR_SIZE,
      'chat-image': this.MAX_IMAGE_SIZE,
      'chat-file': this.MAX_FILE_SIZE,
      'room-media': this.MAX_VIDEO_SIZE,
    };

    const maxSize = limits[category] || this.MAX_FILE_SIZE;
    if (sizeBytes > maxSize) {
      const maxMB = Math.round(maxSize / 1024 / 1024);
      throw new BadRequestException(
        `File too large. Maximum ${maxMB}MB for ${category}`,
      );
    }
  }
}
