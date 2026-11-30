export type VendorInviteStatus = 'pending' | 'submitted' | 'cancelled';
export type VendorSubmissionStatus = 'submitted' | 'accepted' | 'rejected';

export type VendorScope3Category =
  | 'purchased_goods'
  | 'capital_goods'
  | 'fuel_energy'
  | 'upstream_transport'
  | 'waste'
  | 'business_travel'
  | 'employee_commuting'
  | 'upstream_leased'
  | 'other';

export type VendorQuestionnaireAnswers = {
  supplierLegalName: string;
  contactName: string;
  description: string;
  scope3Category: VendorScope3Category;
  quantity: number;
  unit: string;
  activityDate: string;
  facility: string;
  notes: string;
};

export type VendorSubmissionDto = {
  id: string;
  organisationId: string;
  vendorInviteId: string;
  status: VendorSubmissionStatus;
  answers: VendorQuestionnaireAnswers;
  submittedAt: string;
  reviewedAt: string | null;
  documentUploadId: string | null;
};

export type VendorInviteDto = {
  id: string;
  organisationId: string;
  supplierName: string;
  email: string;
  contactName: string;
  status: VendorInviteStatus;
  expiresAt: string;
  usedAt: string | null;
  lastRemindedAt: string | null;
  createdAt: string;
  submission: VendorSubmissionDto | null;
};

export type VendorInvitesListResponse = { invites: VendorInviteDto[] };
export type VendorInviteResponse = { invite: VendorInviteDto; emailSent: boolean };

export type CreateVendorInviteInput = {
  supplierName: string;
  email: string;
  contactName?: string;
};

export type PublicVendorInviteDto = {
  supplierName: string;
  contactName: string;
  organisationName: string;
  expiresAt: string;
  alreadySubmitted: boolean;
};

export type PublicVendorInviteResponse = { invite: PublicVendorInviteDto };

export type SubmitVendorQuestionnaireInput = VendorQuestionnaireAnswers;

export type SubmitVendorQuestionnaireResponse = {
  submissionId: string;
  status: VendorSubmissionStatus;
};

export type AcceptVendorSubmissionInput = {
  factorId: string;
};

export type VendorSubmissionResponse = { submission: VendorSubmissionDto };
