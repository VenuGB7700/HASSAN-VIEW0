export type UserRole = 'OWNER' | 'TEAM_MEMBER';

export type PaymentStatus = 'Received' | 'Pending' | 'Partially Received';

export type PromotionStatus =
  | 'Scheduled'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'Rescheduled';

export type VideoStatus =
  | 'Not Uploaded'
  | 'Uploaded'
  | 'Pending Review'
  | 'Approved'
  | 'Rejected';

export interface MemberPermissions {
  canCreatePromotions: boolean;
  canEditPromotions: boolean;
  canDeletePromotions: boolean;
  canManagePayments: boolean;
  canDeletePayments: boolean;
  canUploadVideos: boolean;
  canReviewVideos: boolean;
  canViewReports: boolean;
  canExportReports: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  contactNumber?: string;
  active: boolean;
  permissions: MemberPermissions;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastLoginAt?: string;
}

export interface Promotion {
  id: string;
  shopName: string;
  promotionDate: string; // YYYY-MM-DD
  promotionTime: string; // HH:mm
  duration: string;
  promotionAmount: number;
  amountReceived: number;
  amountPending: number;
  paymentStatus: PaymentStatus;
  promotionStatus: PromotionStatus;
  videoStatus: VideoStatus;
  assignedMemberId: string;
  assignedMemberName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  createdByName: string;
  updatedBy?: string;
  updatedByName?: string;
}

export interface PaymentTransaction {
  id: string;
  promotionId: string;
  shopName: string;
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  paymentTime: string; // HH:mm
  method: string;
  note: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface VideoSubmission {
  id: string;
  promotionId: string;
  shopName: string;
  promotionDate: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  streamUrl: string;
  description: string;
  submissionDate: string; // YYYY-MM-DD
  assignedMemberId: string;
  assignedMemberName: string;
  uploadedBy: string;
  uploadedByName: string;
  status: VideoStatus;
  reviewFeedback?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  type:
    | 'upcoming'
    | 'today'
    | 'payment_pending'
    | 'payment_overdue'
    | 'video_submitted'
    | 'video_approved'
    | 'video_rejected'
    | 'rescheduled'
    | 'team_activity';
  title: string;
  message: string;
  relatedId?: string;
  readBy: string[];
  createdAt: string;
  createdBy: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  entityType: 'auth' | 'promotion' | 'payment' | 'video' | 'team' | 'settings' | 'backup';
  entityId?: string;
  summary: string;
  actorId: string;
  actorName: string;
  createdAt: string;
}

export interface BusinessSettings {
  id: 'business';
  businessName: string;
  ownerName: string;
  logoUrl: string;
  currencySymbol: string;
  defaultDuration: string;
  themePreference: 'dark' | 'light';
  duplicateWarningEnabled: boolean;
  overdueReminderDays: number;
  updatedAt: string;
  updatedBy: string;
}

export interface AppBootstrapData {
  promotions: Promotion[];
  payments: PaymentTransaction[];
  videos: VideoSubmission[];
  users: UserProfile[];
  notifications: AppNotification[];
  activityLogs: ActivityLog[];
  settings: BusinessSettings;
}

export type NavPageId =
  | 'home'
  | 'payments'
  | 'promotions'
  | 'add-promotion'
  | 'pending-promotions'
  | 'pending-videos'
  | 'pending-payments'
  | 'team'
  | 'reports'
  | 'profile'
  | 'settings';
