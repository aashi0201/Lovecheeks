import {
  Controller,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards';
import { MediaService } from './media.service';

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  /**
   * Request a presigned upload URL.
   * The client then uploads directly to S3/R2 using this URL.
   */
  @Post('upload-url')
  async getUploadUrl(
    @Request() req: any,
    @Body()
    body: {
      fileName: string;
      contentType: string;
      category: 'avatar' | 'chat-image' | 'chat-file' | 'room-media';
      contentLength: number;
    },
  ) {
    return this.mediaService.getUploadUrl(req.user.sub, body);
  }

  /**
   * Confirm an upload was completed.
   */
  @Post('confirm/:fileKey(*)')
  async confirmUpload(
    @Request() req: any,
    @Param('fileKey') fileKey: string,
  ) {
    return this.mediaService.confirmUpload(req.user.sub, fileKey);
  }

  /**
   * Get a signed download URL for a private file.
   */
  @Post('download-url')
  async getDownloadUrl(@Body() body: { fileKey: string }) {
    const url = await this.mediaService.getDownloadUrl(body.fileKey);
    return { downloadUrl: url };
  }

  /**
   * Delete a file.
   */
  @Delete(':fileKey(*)')
  async deleteFile(@Param('fileKey') fileKey: string) {
    await this.mediaService.deleteFile(fileKey);
    return { deleted: true };
  }
}
