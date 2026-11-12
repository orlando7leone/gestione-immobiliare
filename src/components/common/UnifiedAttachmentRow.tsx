import React from 'react';
import { UnifiedAttachmentRow as MainUnifiedAttachmentRow, AttachmentItemData } from '../UnifiedAttachmentRow';

export interface AttachmentItem extends AttachmentItemData {
  id?: string;
  fileId?: string;
  name: string;
  webViewLink?: string;
  mimeType?: string;
  size?: number;
  uploadedAt?: string;
  isOffline?: boolean;
}

export interface UnifiedAttachmentRowProps {
  attachment: AttachmentItem;
  onDelete?: (attachment: AttachmentItem) => void;
  isUploading?: boolean;
}

export const UnifiedAttachmentRow: React.FC<UnifiedAttachmentRowProps> = ({
  attachment,
  onDelete,
  isUploading = false,
}) => {
  return (
    <MainUnifiedAttachmentRow
      attachment={attachment}
      onDelete={onDelete}
      isUploading={isUploading}
    />
  );
};
