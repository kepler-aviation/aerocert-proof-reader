import { IMPOSSIBLE_DATE_MESSAGE, isImpossibleCalendarDate } from './calendarDate';
// Aviation Document Templates for Tokenization Wizard
// Standards: EASA, FAA, ICAO, ATA Spec 2000
/* eslint-disable @typescript-eslint/no-explicit-any */

export type FieldType = 'text' | 'select' | 'date' | 'multiselect' | 'number' | 'textarea' | 'checkbox';
export type TokenType = 'hash_record' | 'dpp';
export type PublicationPolicyMode = 'publish_immediately' | 'approval_required';

export interface PublicationPolicySummary {
  organizationDefault: PublicationPolicyMode;
  templateOverride: PublicationPolicyMode | null;
}

export interface EffectivePublicationPolicySummary {
  mode: PublicationPolicyMode;
  policySource: 'organization' | 'template';
}

export interface TemplateOption {
  value: string;
  label: string;
}

export interface ValidationRule {
  pattern?: RegExp;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  message?: string;
}

// ============================================
// VALIDATION PATTERNS (EASA/FAA Standards)
// ============================================

export const VALIDATION_PATTERNS = {
  // EASA FCL License: XX.FCL.XXXXXX (e.g., FR.FCL.123456)
  EASA_FCL_LICENSE: /^[A-Z]{2}\.FCL\.\d{6}$/,

  // EASA Part-66 License: XX.66.XXXXXX (e.g., FR.66.123456)
  EASA_66_LICENSE: /^[A-Z]{2}\.66\.\d{6}$/,

  // FAA Certificate Number
  FAA_CERTIFICATE: /^\d{7,10}$/,

  // Aircraft Registration (ICAO format, e.g., F-GXXX, N12345, G-ABCD)
  AIRCRAFT_REGISTRATION: /^[A-Z]{1,2}-[A-Z0-9]{2,5}$|^N\d{1,5}[A-Z]{0,2}$/,

  // Part Number (generic aviation format)
  PART_NUMBER: /^[A-Z0-9-]{3,30}$/,

  // Serial Number (alphanumeric)
  SERIAL_NUMBER: /^[A-Z0-9-]{1,30}$/,

  // Form 1 Tracking Number (EASA)
  EASA_FORM1_TRACKING: /^[A-Z0-9-/]{5,25}$/,

  // FAA 8130 Tracking Number
  FAA_8130_TRACKING: /^[A-Z0-9-]{5,25}$/,

  // Work Order Number
  WORK_ORDER: /^[A-Z0-9-/]{3,20}$/,

  // Medical Certificate Number
  MEDICAL_CERT: /^[A-Z0-9-/]{5,20}$/,

  // ATO Approval Number (e.g., FR.ATO.0123)
  ATO_APPROVAL: /^[A-Z]{2}\.ATO\.\d{4}$/,

  // Part-145 Approval Number (e.g., FR.145.0123)
  PART145_APPROVAL: /^[A-Z]{2}\.145\.\d{4}$/,
};

export interface TemplateField {
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  options?: TemplateOption[];
  placeholder?: string;
  description?: string;
  validation?: ValidationRule;
  defaultValue?: string | string[] | number | boolean;
  normalize?: string[];
  // For date fields: validate against another date field
  dateAfter?: string;  // field name that this date must be after
  dateBefore?: string; // field name that this date must be before
  role?: 'expiry' | 'title';
}

export interface DocumentTemplate {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  icon: string;
  tokenType: TokenType;
  standards?: string[];

  // NEW COMPLIANCE FIELDS
  authority?: 'EASA' | 'FAA' | 'ICAO' | 'National' | 'Other';
  jurisdiction?: 'EU' | 'USA' | 'International' | 'Local';
  revisionDate?: string; // Official form revision date (e.g. "2023-01-01")
  templateVersion?: number; // Internal AeroCert version (1, 2, 3...)
  sourceModelId?: string; // backend model id when template comes from document models API
  sourceVersion?: number; // backend model version
  isSystemTemplate?: boolean; // true for builtin/system templates, false for org templates
  publicationPolicy?: PublicationPolicySummary;
  effectivePublicationPolicy?: EffectivePublicationPolicySummary;

  fields: TemplateField[];
}

export interface Category {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  templates: string[]; // template IDs
}

// ============================================
// CATEGORIES
// ============================================

export const categories: Category[] = [
  {
    id: 'process',
    name: 'Process templates',
    description: 'Diplomas, certificates, reports, minutes, and custom records',
    icon: 'FiFileText',
    color: 'blue',
    templates: [
      'process_diploma',
      'process_training_certificate',
      'process_attendance_certificate',
      'process_audit_report',
      'process_meeting_minutes',
      'process_free',
    ],
  },
  {
    id: 'certificates',
    name: 'Certificates & Licenses',
    description: 'Pilot licenses, mechanic licenses, medical certificates, training',
    icon: 'FiAward',
    color: 'emerald',
    templates: ['pilot_license', 'mechanic_license', 'medical_certificate', 'training_certificate'],
  },
  {
    id: 'aircraft',
    name: 'Aircraft Documents',
    description: 'Airworthiness, registration, maintenance',
    icon: 'FiNavigation',
    color: 'blue',
    templates: ['airworthiness_certificate', 'registration_certificate', 'maintenance_record'],
  },
  {
    id: 'parts',
    name: 'Parts & Components',
    description: 'Official Form 1 via system template, FAA 8130-3, traceability',
    icon: 'FiSettings',
    color: 'orange',
    templates: ['faa_8130', 'conformity_certificate', 'ndt_report'],
  },
  {
    id: 'lifecycle_assets',
    name: 'NFT DPP (Legacy)',
    description: 'Legacy passport templates kept for existing records only',
    icon: 'FiRefreshCw',
    color: 'purple',
    templates: ['battery_dpp', 'engine_dpp', 'rotable_dpp'],
  },
  {
    id: 'custom',
    name: 'Custom Document',
    description: 'Create a document with your own fields',
    icon: 'FiEdit3',
    color: 'gray',
    templates: ['custom_document'],
  },
];

// ============================================
// TEMPLATES
// ============================================

export const processTemplates: DocumentTemplate[] = [
  {
    id: 'process_diploma',
    categoryId: 'process',
    name: 'Diploma',
    description: 'Issue a degree or diploma to a graduating student.',
    icon: 'FiAward',
    tokenType: 'hash_record',
    isSystemTemplate: true,
    standards: ['AeroCert Process v1'],
    templateVersion: 1,
    fields: [
      { name: 'student_name', label: 'Student name', type: 'text', required: true },
      { name: 'student_id', label: 'Student ID', type: 'text', required: false },
      { name: 'degree_title', label: 'Degree title', type: 'text', required: true },
      { name: 'honors_grade', label: 'Honors or grade', type: 'text', required: false },
      { name: 'graduation_date', label: 'Graduation date', type: 'date', required: true },
      { name: 'institution', label: 'Institution', type: 'text', required: true },
    ],
  },
  {
    id: 'process_training_certificate',
    categoryId: 'process',
    name: 'Training certificate',
    description: 'Confirm that a learner completed a training program.',
    icon: 'FiBookOpen',
    tokenType: 'hash_record',
    isSystemTemplate: true,
    standards: ['AeroCert Process v1'],
    templateVersion: 1,
    fields: [
      { name: 'student_name', label: 'Student name', type: 'text', required: true },
      { name: 'training_title', label: 'Training title', type: 'text', required: true },
      { name: 'completion_date', label: 'Completion date', type: 'date', required: true },
      { name: 'certificate_number', label: 'Certificate number', type: 'text', required: false },
      { name: 'institution', label: 'Institution', type: 'text', required: true },
    ],
  },
  {
    id: 'process_attendance_certificate',
    categoryId: 'process',
    name: 'Attendance certificate',
    description: 'Confirm attendance at a course, event, or program.',
    icon: 'FiUserCheck',
    tokenType: 'hash_record',
    isSystemTemplate: true,
    standards: ['AeroCert Process v1'],
    templateVersion: 1,
    fields: [
      { name: 'attendee_name', label: 'Attendee name', type: 'text', required: true },
      { name: 'activity_title', label: 'Activity title', type: 'text', required: true },
      { name: 'attendance_date', label: 'Attendance date', type: 'date', required: true },
      { name: 'duration', label: 'Duration', type: 'text', required: false },
      { name: 'institution', label: 'Institution', type: 'text', required: true },
    ],
  },
  {
    id: 'process_audit_report',
    categoryId: 'process',
    name: 'Audit report',
    description: 'Record an audit scope, outcome, and supporting summary.',
    icon: 'FiClipboard',
    tokenType: 'hash_record',
    isSystemTemplate: true,
    standards: ['AeroCert Process v1'],
    templateVersion: 1,
    fields: [
      { name: 'audit_title', label: 'Audit title', type: 'text', required: true },
      { name: 'audited_entity', label: 'Audited entity', type: 'text', required: true },
      { name: 'audit_date', label: 'Audit date', type: 'date', required: true },
      {
        name: 'audit_outcome',
        label: 'Audit outcome',
        type: 'select',
        required: true,
        options: [
          { value: 'passed', label: 'Passed' },
          { value: 'passed_with_observations', label: 'Passed with observations' },
          { value: 'action_required', label: 'Action required' },
        ],
      },
      { name: 'summary', label: 'Summary', type: 'textarea', required: false },
      { name: 'institution', label: 'Issuing organization', type: 'text', required: true },
    ],
  },
  {
    id: 'process_meeting_minutes',
    categoryId: 'process',
    name: 'Meeting minutes',
    description: 'Record participants, decisions, and action items.',
    icon: 'FiUsers',
    tokenType: 'hash_record',
    isSystemTemplate: true,
    standards: ['AeroCert Process v1'],
    templateVersion: 1,
    fields: [
      { name: 'meeting_title', label: 'Meeting title', type: 'text', required: true },
      { name: 'meeting_date', label: 'Meeting date', type: 'date', required: true },
      { name: 'participants', label: 'Participants', type: 'textarea', required: true },
      { name: 'decisions', label: 'Decisions', type: 'textarea', required: true },
      { name: 'action_items', label: 'Action items', type: 'textarea', required: false },
      { name: 'institution', label: 'Organization', type: 'text', required: true },
    ],
  },
  {
    id: 'process_free',
    categoryId: 'process',
    name: 'Free process',
    description: 'Start from a simple record and adapt it to your process.',
    icon: 'FiEdit3',
    tokenType: 'hash_record',
    isSystemTemplate: true,
    standards: ['AeroCert Process v1'],
    templateVersion: 1,
    fields: [
      { name: 'record_title', label: 'Record title', type: 'text', required: true },
      { name: 'subject', label: 'Subject or recipient', type: 'text', required: true },
      { name: 'record_date', label: 'Record date', type: 'date', required: true },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
      { name: 'reference', label: 'Reference', type: 'text', required: false },
      { name: 'institution', label: 'Organization', type: 'text', required: true },
    ],
  },
];

export const templates: DocumentTemplate[] = [
  ...processTemplates,
  // ============================================
  // CATEGORY: Certificates & Licenses
  // ============================================
  {
    id: 'pilot_license',
    categoryId: 'certificates',
    name: 'Pilot License',
    description: 'PPL, CPL, ATPL and associated ratings',
    icon: 'FiAward',
    tokenType: 'hash_record',
    standards: ['EASA Part-FCL', 'FAA Part 61', 'ICAO Annex 1'],
    authority: 'EASA',
    jurisdiction: 'EU',
    templateVersion: 2,
    revisionDate: '2020-03-01',
    fields: [
      {
        name: 'holder_name',
        label: 'Holder Name',
        type: 'text',
        required: true,
        placeholder: 'John Doe',
        validation: { minLength: 2, maxLength: 100, message: 'Name must be between 2 and 100 characters' }
      },
      {
        name: 'holder_dob',
        label: 'Date of Birth',
        type: 'date',
        required: true,
        dateBefore: 'issue_date'
      },
      {
        name: 'license_type',
        label: 'License Type',
        type: 'select',
        required: true,
        options: [
          { value: 'PPL', label: 'PPL - Private Pilot License' },
          { value: 'CPL', label: 'CPL - Commercial Pilot License' },
          { value: 'ATPL', label: 'ATPL - Airline Transport Pilot License' },
          { value: 'LAPL', label: 'LAPL - Light Aircraft Pilot License' },
          { value: 'ULM', label: 'ULM Certificate' },
        ]
      },
      {
        name: 'license_number',
        label: 'License Number',
        type: 'text',
        required: true,
        placeholder: 'FR.FCL.123456',
        description: 'EASA format: XX.FCL.XXXXXX',
        validation: { pattern: VALIDATION_PATTERNS.EASA_FCL_LICENSE, message: 'Invalid format. Use XX.FCL.XXXXXX (e.g. FR.FCL.123456)' }
      },
      {
        name: 'issuing_authority',
        label: 'Issuing Authority',
        type: 'select',
        required: true,
        options: [
          { value: 'DGAC', label: 'DGAC (France)' },
          { value: 'EASA', label: 'EASA' },
          { value: 'FAA', label: 'FAA (USA)' },
          { value: 'CAA_UK', label: 'CAA (UK)' },
          { value: 'OTHER', label: 'Other' },
        ]
      },
      {
        name: 'issue_date',
        label: 'Issue Date',
        type: 'date',
        required: true,
        dateAfter: 'holder_dob',
        dateBefore: 'expiry_date'
      },
      {
        name: 'expiry_date',
        label: 'Expiry Date',
        type: 'date',
        required: false,
        dateAfter: 'issue_date'
      },
      // --- NEW ICAO/EASA FIELDS ---
      {
        name: 'language_proficiency',
        label: 'Language Proficiency (FCL.055)',
        type: 'multiselect',
        required: true,
        options: [
          { value: 'EN_LEVEL4', label: 'English - Level 4 (Operational)' },
          { value: 'EN_LEVEL5', label: 'English - Level 5 (Extended)' },
          { value: 'EN_LEVEL6', label: 'English - Level 6 (Expert)' },
          { value: 'FR_LEVEL4', label: 'French - Level 4' },
          { value: 'FR_LEVEL5', label: 'French - Level 5' },
          { value: 'FR_LEVEL6', label: 'French - Level 6' },
        ]
      },
      {
        name: 'medical_cert_class',
        label: 'Medical Certificate Class',
        type: 'select',
        required: false,
        options: [
          { value: 'CLASS_1', label: 'Class 1 (CPL/ATPL)' },
          { value: 'CLASS_2', label: 'Class 2 (PPL)' },
          { value: 'LAPL', label: 'LAPL' },
        ]
      },
      {
        name: 'medical_expiry_date',
        label: 'Medical Expiry',
        type: 'date',
        required: false,
        dateAfter: 'issue_date'
      },
      // ---------------------------------
      {
        name: 'ratings',
        label: 'Ratings',
        type: 'multiselect',
        required: false,
        options: [
          { value: 'IR', label: 'IR - Instrument Rating' },
          { value: 'ME', label: 'ME - Multi-Engine' },
          { value: 'NIGHT', label: 'Night VFR' },
          { value: 'FI', label: 'FI - Flight Instructor' },
          { value: 'TRI', label: 'TRI - Type Rating Instructor' },
        ]
      },
      {
        name: 'type_ratings',
        label: 'Type Ratings (QT)',
        type: 'text',
        required: false,
        placeholder: 'A320, B737...',
        description: 'List of valid QT'
      },
    ],
  },
  {
    id: 'mechanic_license',
    categoryId: 'certificates',
    name: 'Mechanic License',
    description: 'Part-66 licenses categories B1, B2, C',
    icon: 'FiTool',
    tokenType: 'hash_record',
    standards: ['EASA Part-66', 'FAA Part 65'],
    authority: 'EASA',
    jurisdiction: 'EU',
    templateVersion: 1,
    fields: [
      {
        name: 'holder_name',
        label: 'Holder Name',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Name must be between 2 and 100 characters' }
      },
      {
        name: 'holder_dob',
        label: 'Date of Birth',
        type: 'date',
        required: true,
        dateBefore: 'issue_date'
      },
      {
        name: 'license_number',
        label: 'License Number',
        type: 'text',
        required: true,
        placeholder: 'FR.66.123456',
        description: 'EASA Part-66 format: XX.66.XXXXXX',
        validation: { pattern: VALIDATION_PATTERNS.EASA_66_LICENSE, message: 'Invalid format. Use XX.66.XXXXXX (e.g. FR.66.123456)' }
      },
      {
        name: 'license_category',
        label: 'Category',
        type: 'multiselect',
        required: true,
        options: [
          { value: 'A', label: 'A - Certifying Mechanic' },
          { value: 'B1.1', label: 'B1.1 - Turbine Aeroplane' },
          { value: 'B1.2', label: 'B1.2 - Piston Aeroplane' },
          { value: 'B1.3', label: 'B1.3 - Turbine Helicopter' },
          { value: 'B1.4', label: 'B1.4 - Piston Helicopter' },
          { value: 'B2', label: 'B2 - Avionics' },
          { value: 'B3', label: 'B3 - Light Aircraft' },
          { value: 'C', label: 'C - Base Maintenance' },
        ]
      },
      {
        name: 'issuing_authority',
        label: 'Issuing Authority',
        type: 'select',
        required: true,
        options: [
          { value: 'DGAC', label: 'DGAC (France)' },
          { value: 'EASA', label: 'EASA' },
          { value: 'FAA', label: 'FAA (USA)' },
          { value: 'OTHER', label: 'Other' },
        ]
      },
      {
        name: 'issue_date',
        label: 'Issue Date',
        type: 'date',
        required: true,
        dateAfter: 'holder_dob'
      },
      {
        name: 'type_ratings',
        label: 'Type Ratings',
        type: 'textarea',
        required: false,
        placeholder: 'A320, CFM56-5B...'
      },
      {
        name: 'limitations',
        label: 'Limitations',
        type: 'textarea',
        required: false
      },
    ],
  },
  {
    id: 'medical_certificate',
    categoryId: 'certificates',
    name: 'Medical Certificate',
    description: 'Aviation medical certificates class 1, 2, 3',
    icon: 'FiHeart',
    tokenType: 'hash_record',
    standards: ['EASA Part-MED', 'FAA Part 67', 'ICAO Annex 1'],
    templateVersion: 1,
    fields: [
      {
        name: 'holder_name',
        label: 'Holder Name',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Name must be between 2 and 100 characters' }
      },
      {
        name: 'holder_dob',
        label: 'Date of Birth',
        type: 'date',
        required: true,
        dateBefore: 'examination_date'
      },
      {
        name: 'medical_class',
        label: 'Class',
        type: 'select',
        required: true,
        options: [
          { value: 'CLASS_1', label: 'Class 1 (Professional Pilot)' },
          { value: 'CLASS_2', label: 'Class 2 (Private Pilot)' },
          { value: 'CLASS_3', label: 'Class 3 (Air Traffic Controller)' },
          { value: 'LAPL', label: 'LAPL Medical' },
        ]
      },
      {
        name: 'certificate_number',
        label: 'Certificate Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.MEDICAL_CERT, message: 'Invalid format (5-20 alphanumeric characters)' }
      },
      {
        name: 'aero_medical_center',
        label: 'Approved Medical Center',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid center name' }
      },
      {
        name: 'examiner_name',
        label: 'Medical Examiner',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid examiner name' }
      },
      {
        name: 'examination_date',
        label: 'Examination Date',
        type: 'date',
        required: true,
        dateAfter: 'holder_dob',
        dateBefore: 'expiry_date'
      },
      {
        name: 'expiry_date',
        label: 'Expiry Date',
        type: 'date',
        required: true,
        dateAfter: 'examination_date'
      },
      {
        name: 'restrictions',
        label: 'Restrictions',
        type: 'textarea',
        required: false,
        placeholder: 'VDL, VML, VNL...',
        description: 'EASA/FAA restriction codes'
      },
    ],
  },
  {
    id: 'training_certificate',
    categoryId: 'certificates',
    name: 'Training Certificate',
    description: 'CRM, DGR, security, special qualifications',
    icon: 'FiBookOpen',
    tokenType: 'hash_record',
    standards: ['EASA Part-OPS', 'IATA DGR'],
    templateVersion: 1,
    fields: [
      {
        name: 'trainee_name',
        label: 'Trainee Name',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Name must be between 2 and 100 characters' }
      },
      {
        name: 'training_type',
        label: 'Training Type',
        type: 'select',
        required: true,
        options: [
          { value: 'CRM', label: 'CRM - Crew Resource Management' },
          { value: 'DGR', label: 'Dangerous Goods' },
          { value: 'SECURITY', label: 'Aviation Security' },
          { value: 'SAFETY', label: 'Flight Safety' },
          { value: 'RVSM', label: 'RVSM' },
          { value: 'PBN', label: 'PBN - Performance Based Navigation' },
          { value: 'ETOPS', label: 'ETOPS' },
          { value: 'INITIAL', label: 'Initial Training' },
          { value: 'RECURRENT', label: 'Recurrent Training' },
          { value: 'OTHER', label: 'Other' },
        ]
      },
      {
        name: 'training_organization',
        label: 'Training Organization',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid organization name' }
      },
      {
        name: 'ato_approval_number',
        label: 'ATO Approval Number',
        type: 'text',
        required: false,
        placeholder: 'FR.ATO.0123',
        description: 'Format: XX.ATO.XXXX',
        validation: { pattern: VALIDATION_PATTERNS.ATO_APPROVAL, message: 'Invalid format. Use XX.ATO.XXXX' }
      },
      {
        name: 'start_date',
        label: 'Start Date',
        type: 'date',
        required: true,
        dateBefore: 'end_date'
      },
      {
        name: 'end_date',
        label: 'End Date',
        type: 'date',
        required: true,
        dateAfter: 'start_date'
      },
      {
        name: 'result',
        label: 'Result',
        type: 'select',
        required: true,
        options: [
          { value: 'PASS', label: 'Pass' },
          { value: 'FAIL', label: 'Fail' },
        ]
      },
      {
        name: 'instructor_name',
        label: 'Instructor/Examiner',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid instructor name' }
      },
      {
        name: 'validity_period',
        label: 'Validity Period (months)',
        type: 'number',
        required: true,
        placeholder: '12',
        description: 'Required. The expiry date will be calculated automatically.',
        validation: { min: 1, max: 120, message: 'Duration must be between 1 and 120 months' }
      },
      {
        name: 'certificate_number',
        label: 'Certificate Number',
        type: 'text',
        required: false
      },
    ],
  },

  // ============================================
  // CATEGORY: Aircraft Documents
  // ============================================
  {
    id: 'airworthiness_certificate',
    categoryId: 'aircraft',
    name: 'Airworthiness Certificate',
    description: 'Standard, restricted or special airworthiness certificate',
    icon: 'FiShield',
    tokenType: 'hash_record',
    standards: ['EASA Part-21', 'FAA Part 21', 'ICAO Annex 8'],
    authority: 'EASA',
    jurisdiction: 'EU',
    templateVersion: 1,
    fields: [
      {
        name: 'registration',
        label: 'Registration',
        type: 'text',
        required: true,
        placeholder: 'F-GXXX',
        description: 'ICAO format: X-XXXX or NXXXXX',
        validation: { pattern: VALIDATION_PATTERNS.AIRCRAFT_REGISTRATION, message: 'Invalid registration format (e.g. F-GXXX, N12345)' }
      },
      {
        name: 'aircraft_type',
        label: 'Aircraft Type',
        type: 'text',
        required: true,
        placeholder: 'Airbus A320-214',
        validation: { minLength: 2, maxLength: 50, message: 'Invalid aircraft type' }
      },
      {
        name: 'manufacturer',
        label: 'Manufacturer',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 50, message: 'Invalid manufacturer' }
      },
      {
        name: 'serial_number',
        label: 'Serial Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid serial number (alphanumeric and dashes)' }
      },
      {
        name: 'owner_operator',
        label: 'Owner/Operator',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid owner/operator' }
      },
      {
        name: 'certificate_type',
        label: 'Certificate Type',
        type: 'select',
        required: true,
        options: [
          { value: 'STANDARD', label: 'Standard' },
          { value: 'RESTRICTED', label: 'Restricted' },
          { value: 'SPECIAL', label: 'Special' },
          { value: 'EXPERIMENTAL', label: 'Experimental' },
        ]
      },
      {
        name: 'issuing_authority',
        label: 'Issuing Authority',
        type: 'select',
        required: true,
        options: [
          { value: 'DGAC', label: 'DGAC (France)' },
          { value: 'EASA', label: 'EASA' },
          { value: 'FAA', label: 'FAA (USA)' },
          { value: 'OTHER', label: 'Other' },
        ]
      },
      {
        name: 'certificate_number',
        label: 'Certificate Number',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 30, message: 'Invalid certificate number' }
      },
      {
        name: 'issue_date',
        label: 'Issue Date',
        type: 'date',
        required: true
      },
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        required: false,
        options: [
          { value: 'TRANSPORT', label: 'Transport' },
          { value: 'NORMAL', label: 'Normal' },
          { value: 'UTILITY', label: 'Utility' },
          { value: 'ACROBATIC', label: 'Acrobatic' },
        ]
      },
    ],
  },
  {
    id: 'registration_certificate',
    categoryId: 'aircraft',
    name: 'Registration Certificate',
    description: 'Ownership and registration document',
    icon: 'FiFileText',
    tokenType: 'hash_record',
    standards: ['ICAO Annex 7', 'National Aviation Regulations'],
    templateVersion: 1,
    fields: [
      {
        name: 'registration',
        label: 'Registration',
        type: 'text',
        required: true,
        placeholder: 'F-GXXX',
        validation: { pattern: VALIDATION_PATTERNS.AIRCRAFT_REGISTRATION, message: 'Invalid registration format' }
      },
      {
        name: 'aircraft_type',
        label: 'Aircraft Type',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 50, message: 'Invalid aircraft type' }
      },
      {
        name: 'manufacturer',
        label: 'Manufacturer',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 50, message: 'Invalid manufacturer' }
      },
      {
        name: 'serial_number',
        label: 'Serial Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid serial number' }
      },
      {
        name: 'owner_name',
        label: 'Owner Name',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid name' }
      },
      {
        name: 'owner_address',
        label: 'Owner Address',
        type: 'textarea',
        required: true,
        validation: { minLength: 10, maxLength: 300, message: 'Invalid address (10-300 characters)' }
      },
      {
        name: 'registration_date',
        label: 'Registration Date',
        type: 'date',
        required: true
      },
      {
        name: 'state_of_registry',
        label: 'State of Registry',
        type: 'text',
        required: true,
        placeholder: 'France',
        validation: { minLength: 2, maxLength: 50, message: 'Invalid state' }
      },
    ],
  },
  {
    id: 'maintenance_record',
    categoryId: 'aircraft',
    name: 'Maintenance Record',
    description: 'Aircraft maintenance record',
    icon: 'FiClipboard',
    tokenType: 'hash_record',
    standards: ['EASA Part-M', 'EASA Part-145', 'FAA Part 43'],
    templateVersion: 1,
    fields: [
      {
        name: 'registration',
        label: 'Registration',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.AIRCRAFT_REGISTRATION, message: 'Invalid registration format' }
      },
      {
        name: 'aircraft_type',
        label: 'Aircraft Type',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 50, message: 'Invalid type' }
      },
      {
        name: 'serial_number',
        label: 'Serial Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid serial number' }
      },
      {
        name: 'work_order_number',
        label: 'Work Order Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.WORK_ORDER, message: 'Invalid work order number format' }
      },
      {
        name: 'maintenance_type',
        label: 'Maintenance Type',
        type: 'select',
        required: true,
        options: [
          { value: 'LINE', label: 'Line Maintenance' },
          { value: 'BASE', label: 'Base Maintenance' },
          { value: 'CHECK_A', label: 'A Check' },
          { value: 'CHECK_C', label: 'C Check' },
          { value: 'CHECK_D', label: 'D Check' },
          { value: 'UNSCHEDULED', label: 'Unscheduled' },
        ]
      },
      {
        name: 'work_description',
        label: 'Work Description',
        type: 'textarea',
        required: true,
        validation: { minLength: 10, maxLength: 2000, message: 'Description too short or too long' }
      },
      {
        name: 'maintenance_org',
        label: 'Part-145 Organization',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid organization name' }
      },
      {
        name: 'approval_number',
        label: 'Approval Number',
        type: 'text',
        required: true,
        placeholder: 'FR.145.0123',
        validation: { pattern: VALIDATION_PATTERNS.PART145_APPROVAL, message: 'Invalid format. Use XX.145.XXXX' }
      },
      {
        name: 'completion_date',
        label: 'Completion Date',
        type: 'date',
        required: true
      },
      {
        name: 'release_to_service',
        label: 'Release to Service (CRS)',
        type: 'select',
        required: true,
        options: [
          { value: 'YES', label: 'Yes' },
          { value: 'NO', label: 'No' },
        ]
      },
      {
        name: 'certifying_staff',
        label: 'Certifying Staff',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid name' }
      },
      {
        name: 'license_number',
        label: 'Part-66 License No.',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.EASA_66_LICENSE, message: 'Invalid format. Use XX.66.XXXXXX' }
      },
    ],
  },

  // ============================================
  // CATEGORY: Parts & Components
  // ============================================
  {
    id: 'easa_form1',
    categoryId: 'parts',
    name: 'Legacy EASA Form 1 (static fallback)',
    description: 'Legacy static preset, the official tokenization flow uses the backend system template.',
    icon: 'FiCheckSquare',
    tokenType: 'hash_record',
    standards: ['EASA Part-21', 'EASA Part-145'],
    authority: 'EASA',
    jurisdiction: 'EU',
    templateVersion: 2,
    revisionDate: '2023-01-01',
    fields: [
      // Box 1
      {
        name: 'competent_authority',
        label: '1. Competent Authority',
        type: 'select',
        required: true,
        options: [
          { value: 'DGAC', label: 'France (DGAC)' },
          { value: 'LBA', label: 'Germany (LBA)' },
          { value: 'EASA', label: 'EASA (Organization)' },
          { value: 'CAA_UK', label: 'UK (CAA)' },
          { value: 'OTHER', label: 'Other (EASA Member)' }
        ]
      },
      // Box 3
      {
        name: 'form_tracking_number',
        label: '3. Form 1 Tracking Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.EASA_FORM1_TRACKING, message: 'Invalid tracking number format' }
      },
      // Box 4
      {
        name: 'approving_organization',
        label: '4. Organization (Name & Address)',
        type: 'textarea',
        required: true,
        description: 'Full name and address of the approved organization',
        validation: { minLength: 10, maxLength: 300, message: 'Invalid address' }
      },
      // Box 6
      {
        name: 'item_description',
        label: '6. Item Description',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 200, message: 'Invalid description' }
      },
      // Case 7
      {
        name: 'part_number',
        label: '7. Part Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.PART_NUMBER, message: 'Invalid Part Number format' }
      },
      // Box 8
      {
        name: 'quantity',
        label: '8. Quantity',
        type: 'number',
        required: true,
        validation: { min: 1, max: 99999, message: 'Invalid quantity (1-99999)' }
      },
      // Box 9
      {
        name: 'serial_batch',
        label: '9. Serial / Batch No.',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid serial/batch format' }
      },
      // Box 10
      {
        name: 'status',
        label: '10. Status',
        type: 'select',
        required: true,
        options: [
          { value: 'NEW', label: 'New' },
          { value: 'OVERHAULED', label: 'Overhauled' },
          { value: 'REPAIRED', label: 'Repaired' },
          { value: 'INSPECTED', label: 'Inspected / Tested' },
          { value: 'MODIFIED', label: 'Modified' },
          { value: 'PROTOTYPE', label: 'Prototype' },
        ]
      },
      // Box 12
      {
        name: 'remarks',
        label: '12. Remarks',
        type: 'textarea',
        required: false,
        placeholder: 'Work Order, AD/SB applied...',
      },
      // Box 14a
      {
        name: 'release_statement_part145',
        label: '14a. Release Part-145.A.50',
        type: 'checkbox',
        required: false,
        options: [
            { value: 'true', label: 'Certifies that work has been performed in accordance with Part-145' }
        ]
      },
      // Box 14b
      {
        name: 'release_statement_other',
        label: '14a. Other Regulation',
        type: 'text',
        required: false,
        placeholder: 'Specify if other than Part-145.A.50'
      },
      // Box 14d
      {
        name: 'authorized_signature',
        label: '14d. Authorized Signature',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid name' }
      },
      // Box 14e
      {
        name: 'approval_reference',
        label: '14e. Approval Reference',
        type: 'text',
        required: true,
        description: 'E.g. FR.145.XXXX',
        validation: { minLength: 3, maxLength: 30, message: 'Invalid reference' }
      },
      // Box 14b (Date)
      {
        name: 'release_date',
        label: '14b. Date',
        type: 'date',
        required: true
      },
    ],
  },
  {
    id: 'faa_8130',
    categoryId: 'parts',
    name: 'FAA 8130-3',
    description: 'Airworthiness Approval Tag (FAA)',
    icon: 'FiCheckSquare',
    tokenType: 'hash_record',
    standards: ['FAA Order 8130.21', 'FAA Part 21'],
    authority: 'FAA',
    jurisdiction: 'USA',
    templateVersion: 2,
    revisionDate: '2023-01-01',
    fields: [
      {
        name: 'form_tracking_number',
        label: '3. Form Tracking Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.FAA_8130_TRACKING, message: 'Invalid tracking number format' }
      },
      {
        name: 'approving_organization',
        label: '4. Organization Name and Address',
        type: 'textarea',
        required: true,
        validation: { minLength: 2, maxLength: 200, message: 'Invalid organization name' }
      },
      {
        name: 'work_order',
        label: '5. Work Order / Contract / Invoice',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.WORK_ORDER, message: 'Invalid format' }
      },
      {
        name: 'item_name',
        label: '6. Item Name',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid item name' }
      },
      {
        name: 'part_number',
        label: '7. Part Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.PART_NUMBER, message: 'Invalid Part Number format' }
      },
      {
        name: 'quantity',
        label: '9. Quantity',
        type: 'number',
        required: true,
        validation: { min: 1, max: 99999, message: 'Invalid quantity' }
      },
      {
        name: 'serial_number',
        label: '10. Serial Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid Serial Number format' }
      },
      {
        name: 'status',
        label: '11. Status / Work',
        type: 'select',
        required: true,
        options: [
          { value: 'NEW', label: 'New / Newly Overhauled' },
          { value: 'PROTOTYPE', label: 'Prototype' },
          { value: 'INSPECTED', label: 'Inspected / Tested' },
          { value: 'REPAIRED', label: 'Repaired' },
          { value: 'MODIFIED', label: 'Modified' },
        ]
      },
      {
        name: 'remarks',
        label: '12. Remarks',
        type: 'textarea',
        required: false
      },
      // Block 13 - Production (New) OR Block 14 - Maintenance (Return to Service)
      {
        name: 'approval_type',
        label: 'Approval Type',
        type: 'select',
        required: true,
        options: [
          { value: 'PRODUCTION', label: 'Block 13a. Approved Design Data (Production)' },
          { value: 'MAINTENANCE', label: 'Block 14a. 14 CFR 43.9 Return to Service' },
        ]
      },
      {
        name: 'approval_number',
        label: 'Certificate Number (13c / 14c)',
        type: 'text',
        required: true,
        description: 'FAA Certificate Number (Part 21 or Part 145)',
        validation: { minLength: 3, maxLength: 30, message: 'Invalid approval number' }
      },
      {
        name: 'authorized_signature',
        label: 'Authorized Signature (13d / 14d)',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid name' }
      },
      {
        name: 'release_date',
        label: 'Date (13e / 14e)',
        type: 'date',
        required: true
      },
    ],
  },
  {
    id: 'conformity_certificate',
    categoryId: 'parts',
    name: 'Certificate of Conformity',
    description: 'Generic Certificate of Conformity (CoC)',
    icon: 'FiCheckCircle',
    tokenType: 'hash_record',
    standards: ['AS9100', 'EN9100'],
    templateVersion: 1,
    fields: [
      {
        name: 'certificate_number',
        label: 'Certificate No.',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 30, message: 'Invalid number' }
      },
      {
        name: 'manufacturer',
        label: 'Manufacturer',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid manufacturer name' }
      },
      {
        name: 'item_description',
        label: 'Item Description',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 200, message: 'Invalid description' }
      },
      {
        name: 'part_number',
        label: 'Part Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.PART_NUMBER, message: 'Invalid Part Number format' }
      },
      {
        name: 'serial_batch',
        label: 'Serial / Batch No.',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid format' }
      },
      {
        name: 'quantity',
        label: 'Quantity',
        type: 'number',
        required: true,
        validation: { min: 1, max: 99999, message: 'Invalid quantity' }
      },
      {
        name: 'purchase_order',
        label: 'Purchase Order No.',
        type: 'text',
        required: false
      },
      {
        name: 'specifications',
        label: 'Applied Specifications',
        type: 'textarea',
        required: true,
        validation: { minLength: 5, maxLength: 500, message: 'Invalid specifications' }
      },
      {
        name: 'test_reports',
        label: 'Referenced Test Reports',
        type: 'text',
        required: false
      },
      {
        name: 'issue_date',
        label: 'Issue Date',
        type: 'date',
        required: true
      },
      {
        name: 'quality_representative',
        label: 'Quality Representative',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid name' }
      },
    ],
  },
  {
    id: 'ndt_report',
    categoryId: 'parts',
    name: 'NDT Report',
    description: 'Non-Destructive Testing',
    icon: 'FiSearch',
    tokenType: 'hash_record',
    standards: ['NAS 410', 'EN 4179', 'ASNT'],
    templateVersion: 1,
    fields: [
      {
        name: 'report_number',
        label: 'Report No.',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 30, message: 'Invalid report number' }
      },
      {
        name: 'inspection_method',
        label: 'Inspection Method',
        type: 'select',
        required: true,
        options: [
          { value: 'PT', label: 'Penetrant Testing (PT)' },
          { value: 'MT', label: 'Magnetic Particle Testing (MT)' },
          { value: 'UT', label: 'Ultrasonic Testing (UT)' },
          { value: 'RT', label: 'Radiographic Testing (RT)' },
          { value: 'ET', label: 'Eddy Current Testing (ET)' },
          { value: 'VT', label: 'Visual Testing (VT)' },
        ]
      },
      {
        name: 'part_description',
        label: 'Part Description',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 200, message: 'Invalid description' }
      },
      {
        name: 'part_number',
        label: 'Part Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.PART_NUMBER, message: 'Invalid Part Number format' }
      },
      {
        name: 'serial_number',
        label: 'Serial Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid Serial Number format' }
      },
      {
        name: 'inspection_procedure',
        label: 'Procedure Used',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 100, message: 'Invalid procedure' }
      },
      {
        name: 'acceptance_criteria',
        label: 'Acceptance Criteria',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 200, message: 'Invalid criteria' }
      },
      {
        name: 'result',
        label: 'Result',
        type: 'select',
        required: true,
        options: [
          { value: 'ACCEPTABLE', label: 'Acceptable' },
          { value: 'REJECTED', label: 'Rejected' },
          { value: 'CONDITIONAL', label: 'Conditionally Accepted' },
        ]
      },
      {
        name: 'indications_found',
        label: 'Indications Found',
        type: 'textarea',
        required: false
      },
      {
        name: 'inspection_date',
        label: 'Inspection Date',
        type: 'date',
        required: true
      },
      {
        name: 'inspector_name',
        label: 'Inspector Name',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid name' }
      },
      {
        name: 'inspector_cert_level',
        label: 'Certification Level',
        type: 'select',
        required: true,
        options: [
          { value: 'LEVEL_1', label: 'Level 1' },
          { value: 'LEVEL_2', label: 'Level 2' },
          { value: 'LEVEL_3', label: 'Level 3' },
        ]
      },
      {
        name: 'inspector_cert_number',
        label: 'Certification No.',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 30, message: 'Invalid certification number' }
      },
    ],
  },

  // ============================================
  // CATEGORY: NFT DPP
  // ============================================
  {
    id: 'battery_dpp',
    categoryId: 'lifecycle_assets',
    name: 'Battery DPP (Legacy)',
    description: 'Legacy Digital Product Passport template kept for existing records',
    icon: 'FiBattery',
    tokenType: 'dpp',
    standards: ['EU Battery Regulation 2023/1542', 'ATA Spec 2000'],
    authority: 'EASA',
    jurisdiction: 'EU',
    templateVersion: 1,
    fields: [
      {
        name: 'serial_number',
        label: 'Serial Number',
        type: 'text',
        required: true,
        placeholder: 'BAT-2024-001234',
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid serial number format' }
      },
      {
        name: 'battery_model',
        label: 'Battery Model',
        type: 'text',
        required: true,
        placeholder: 'LFP-48V-100AH',
        validation: { minLength: 2, maxLength: 50, message: 'Battery model: 2-50 characters' }
      },
      {
        name: 'manufacturer',
        label: 'Manufacturer',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Manufacturer name: 2-100 characters' }
      },
      {
        name: 'manufacturing_date',
        label: 'Manufacturing Date',
        type: 'date',
        required: true
      },
      {
        name: 'chemistry',
        label: 'Battery Chemistry',
        type: 'select',
        required: true,
        options: [
          { value: 'Li-ion', label: 'Li-ion' },
          { value: 'LFP', label: 'LFP' },
          { value: 'NMC', label: 'NMC' },
          { value: 'NCA', label: 'NCA' },
          { value: 'LTO', label: 'LTO' },
          { value: 'Solid-State', label: 'Solid-State' },
          { value: 'Other', label: 'Other' },
        ]
      },
      {
        name: 'capacity_ah',
        label: 'Capacity (Ah)',
        type: 'number',
        required: true,
        validation: { min: 0.001, max: 100000, message: 'Capacity: 0.001 - 100,000 Ah' }
      },
      {
        name: 'voltage_v',
        label: 'Voltage (V)',
        type: 'number',
        required: false,
        validation: { min: 1, max: 1000, message: 'Voltage: 1 - 1000 V' }
      },
      {
        name: 'weight_kg',
        label: 'Weight (kg)',
        type: 'number',
        required: false,
        validation: { min: 0, max: 100000, message: 'Weight: 0 - 100,000 kg' }
      },
      {
        name: 'owner_address',
        label: 'Owner Ethereum Address',
        type: 'text',
        required: true,
        placeholder: '0x...',
        description: 'Initial owner Ethereum address',
        validation: { pattern: /^0x[a-fA-F0-9]{40}$/, message: 'Invalid address format (0x + 40 hex characters)' }
      },
    ],
  },
  {
    id: 'engine_dpp',
    categoryId: 'lifecycle_assets',
    name: 'Engine DPP',
    description: 'Digital Product Passport for engines and APU',
    icon: 'FiSettings',
    tokenType: 'dpp',
    standards: ['EASA Part-21', 'ATA Spec 2000', 'FAA Part 33'],
    authority: 'EASA',
    jurisdiction: 'EU',
    templateVersion: 1,
    fields: [
      {
        name: 'serial_number',
        label: 'Serial Number (ESN)',
        type: 'text',
        required: true,
        placeholder: 'ESN-123456',
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid ESN format' }
      },
      {
        name: 'battery_model',
        label: 'Engine Model',
        type: 'text',
        required: true,
        placeholder: 'CFM56-5B, PW1100G, LEAP-1A...',
        validation: { minLength: 2, maxLength: 50, message: 'Model: 2-50 characters' }
      },
      {
        name: 'manufacturer',
        label: 'Manufacturer',
        type: 'select',
        required: true,
        options: [
          { value: 'CFM', label: 'CFM International' },
          { value: 'GE', label: 'GE Aerospace' },
          { value: 'PW', label: 'Pratt & Whitney' },
          { value: 'RR', label: 'Rolls-Royce' },
          { value: 'SAFRAN', label: 'Safran Aircraft Engines' },
          { value: 'HONEYWELL', label: 'Honeywell Aerospace' },
          { value: 'OTHER', label: 'Other' },
        ]
      },
      {
        name: 'manufacturing_date',
        label: 'Manufacturing Date',
        type: 'date',
        required: true
      },
      {
        name: 'engine_type',
        label: 'Engine Type',
        type: 'select',
        required: true,
        options: [
          { value: 'TURBOFAN', label: 'Turbofan' },
          { value: 'TURBOJET', label: 'Turbojet' },
          { value: 'TURBOPROP', label: 'Turboprop' },
          { value: 'TURBOSHAFT', label: 'Turboshaft' },
          { value: 'APU', label: 'APU' },
          { value: 'PISTON', label: 'Piston Engine' },
        ]
      },
      {
        name: 'thrust_rating',
        label: 'Thrust/Power Rating',
        type: 'text',
        required: false,
        placeholder: '27,000 lbf or 2,500 SHP',
        description: 'Thrust (lbf/kN) or power (SHP/kW)'
      },
      {
        name: 'total_cycles',
        label: 'Total Cycles (TSN)',
        type: 'number',
        required: true,
        validation: { min: 0, max: 200000, message: 'Cycles: 0 - 200,000' }
      },
      {
        name: 'total_hours',
        label: 'Total Hours (TSN)',
        type: 'number',
        required: true,
        validation: { min: 0, max: 200000, message: 'Hours: 0 - 200,000' }
      },
      {
        name: 'last_overhaul_date',
        label: 'Last Overhaul Date',
        type: 'date',
        required: false
      },
      {
        name: 'operational_status',
        label: 'Operational Status',
        type: 'select',
        required: true,
        options: [
          { value: 'Serviceable', label: 'Serviceable' },
          { value: 'Unserviceable', label: 'Unserviceable' },
          { value: 'In_Overhaul', label: 'In Overhaul' },
          { value: 'In_Storage', label: 'In Storage' },
          { value: 'Scrapped', label: 'Scrapped' },
        ]
      },
      {
        name: 'owner_address',
        label: 'Owner Ethereum Address',
        type: 'text',
        required: true,
        placeholder: '0x...',
        validation: { pattern: /^0x[a-fA-F0-9]{40}$/, message: 'Invalid address format' }
      },
    ],
  },
  {
    id: 'rotable_dpp',
    categoryId: 'lifecycle_assets',
    name: 'Rotable Part DPP',
    description: 'Digital Product Passport for life-limited parts (LRU, landing gear, propellers...)',
    icon: 'FiRefreshCw',
    tokenType: 'dpp',
    standards: ['EASA Part-21', 'ATA Spec 2000', 'MSG-3'],
    authority: 'EASA',
    jurisdiction: 'EU',
    templateVersion: 1,
    fields: [
      {
        name: 'serial_number',
        label: 'Serial Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.SERIAL_NUMBER, message: 'Invalid serial number format' }
      },
      {
        name: 'part_number',
        label: 'Part Number',
        type: 'text',
        required: true,
        validation: { pattern: VALIDATION_PATTERNS.PART_NUMBER, message: 'Invalid P/N format' }
      },
      {
        name: 'battery_model',
        label: 'Designation',
        type: 'text',
        required: true,
        placeholder: 'Main Landing Gear, IDG, RAT...',
        validation: { minLength: 2, maxLength: 100, message: 'Designation: 2-100 characters' }
      },
      {
        name: 'manufacturer',
        label: 'OEM Manufacturer',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Manufacturer: 2-100 characters' }
      },
      {
        name: 'manufacturing_date',
        label: 'Manufacturing Date',
        type: 'date',
        required: true
      },
      {
        name: 'ata_chapter',
        label: 'ATA Chapter',
        type: 'select',
        required: true,
        options: [
          { value: '21', label: 'ATA 21 - Air Conditioning' },
          { value: '24', label: 'ATA 24 - Electrical Power' },
          { value: '27', label: 'ATA 27 - Flight Controls' },
          { value: '29', label: 'ATA 29 - Hydraulic Power' },
          { value: '32', label: 'ATA 32 - Landing Gear' },
          { value: '34', label: 'ATA 34 - Navigation' },
          { value: '36', label: 'ATA 36 - Pneumatic' },
          { value: '49', label: 'ATA 49 - APU' },
          { value: '61', label: 'ATA 61 - Propeller' },
          { value: '71', label: 'ATA 71 - Power Plant' },
          { value: '72', label: 'ATA 72 - Engine' },
          { value: 'OTHER', label: 'Other' },
        ]
      },
      {
        name: 'life_limit_cycles',
        label: 'Cycle Life Limit',
        type: 'number',
        required: false,
        description: 'Life limit in cycles (if applicable)',
        validation: { min: 0, max: 500000, message: 'Life limit: 0 - 500,000 cycles' }
      },
      {
        name: 'life_limit_hours',
        label: 'Hour Life Limit',
        type: 'number',
        required: false,
        description: 'Life limit in hours (if applicable)',
        validation: { min: 0, max: 500000, message: 'Life limit: 0 - 500,000 hours' }
      },
      {
        name: 'current_cycles',
        label: 'Current Cycles (TSN)',
        type: 'number',
        required: true,
        validation: { min: 0, max: 500000, message: 'Cycles: 0 - 500,000' }
      },
      {
        name: 'current_hours',
        label: 'Current Hours (TSN)',
        type: 'number',
        required: true,
        validation: { min: 0, max: 500000, message: 'Hours: 0 - 500,000' }
      },
      {
        name: 'operational_status',
        label: 'Status',
        type: 'select',
        required: true,
        options: [
          { value: 'Serviceable', label: 'Serviceable' },
          { value: 'Unserviceable', label: 'Unserviceable' },
          { value: 'In_Repair', label: 'In Repair' },
          { value: 'In_Storage', label: 'In Storage' },
          { value: 'Scrapped', label: 'Scrapped' },
        ]
      },
      {
        name: 'owner_address',
        label: 'Owner Ethereum Address',
        type: 'text',
        required: true,
        placeholder: '0x...',
        validation: { pattern: /^0x[a-fA-F0-9]{40}$/, message: 'Invalid address format' }
      },
    ],
  },

  // ============================================
  // CATEGORY: Custom Document
  // ============================================
  {
    id: 'custom_document',
    categoryId: 'custom',
    name: 'Custom Document',
    description: 'Create your own document structure',
    icon: 'FiEdit3',
    tokenType: 'hash_record',
    templateVersion: 1,
    fields: [
      {
        name: 'document_title',
        label: 'Document Title',
        type: 'text',
        required: true,
        validation: { minLength: 3, maxLength: 100, message: 'Invalid title (3-100 characters)' }
      },
      {
        name: 'document_type',
        label: 'Document Type',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 50, message: 'Invalid type' }
      },
      {
        name: 'reference_number',
        label: 'Reference Number',
        type: 'text',
        required: false
      },
      {
        name: 'issuer',
        label: 'Issuer',
        type: 'text',
        required: true,
        validation: { minLength: 2, maxLength: 100, message: 'Invalid issuer' }
      },
      {
        name: 'recipient',
        label: 'Recipient',
        type: 'text',
        required: false
      },
      {
        name: 'issue_date',
        label: 'Issue Date',
        type: 'date',
        required: true,
        dateBefore: 'expiry_date'
      },
      {
        name: 'expiry_date',
        label: 'Expiry Date',
        type: 'date',
        required: false,
        dateAfter: 'issue_date'
      },
      {
        name: 'description',
        label: 'Description',
        type: 'textarea',
        required: true,
        placeholder: 'Describe the document content...',
        validation: { minLength: 10, maxLength: 2000, message: 'Invalid description (10-2000 characters)' }
      },
      {
        name: 'additional_info',
        label: 'Additional Information',
        type: 'textarea',
        required: false
      },
    ],
  },
];

// ============================================
// HELPER FUNCTIONS
// ============================================

export function getCategoryById(id: string): Category | undefined {
  return categories.find(cat => cat.id === id);
}

export function getTemplateById(id: string): DocumentTemplate | undefined {
  return templates.find(tpl => tpl.id === id);
}

export function getTemplatesByCategory(categoryId: string): DocumentTemplate[] {
  return templates.filter(tpl => tpl.categoryId === categoryId);
}

export function getCategoryTemplates(categoryId: string): DocumentTemplate[] {
  const category = getCategoryById(categoryId);
  if (!category) return [];
  return category.templates.map(id => getTemplateById(id)).filter(Boolean) as DocumentTemplate[];
}

export function isLegacyStaticForm1Template(template: DocumentTemplate | null | undefined): boolean {
  return Boolean(template && template.id === 'easa_form1' && !template.sourceModelId);
}

// ============================================
// VALIDATION HELPER FUNCTIONS
// ============================================

export function validateField(field: TemplateField, value: any, formData: Record<string, any>): string | null {
  // Required check
  if (field.required && (value === undefined || value === null || value === '')) {
    return `${field.label} is required`;
  }

  // Skip further validation if empty and not required
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (field.type === 'date' && isImpossibleCalendarDate(value)) {
    return IMPOSSIBLE_DATE_MESSAGE;
  }

  const rule = field.validation;
  if (rule?.pattern && typeof value === 'string' && !rule.pattern.test(value)) {
    return rule.message ?? `${field.label} does not have the expected format.`;
  }

  if (typeof value === 'string') {
    if (rule?.minLength && value.length < rule.minLength) {
      return rule.message ?? `${field.label} must be at least ${rule.minLength} characters.`;
    }
    if (rule?.maxLength && value.length > rule.maxLength) {
      return rule.message ?? `${field.label} must be at most ${rule.maxLength} characters.`;
    }
  }

  if (field.type === 'number' && typeof value === 'number') {
    if (rule?.min !== undefined && value < rule.min) {
      return rule.message ?? `${field.label} must be at least ${rule.min}.`;
    }
    if (rule?.max !== undefined && value > rule.max) {
      return rule.message ?? `${field.label} must be at most ${rule.max}.`;
    }
  }

  // Date validation against other fields
  if (field.type === 'date' && value) {
    const currentDate = new Date(value);

    if (field.dateAfter && formData[field.dateAfter]) {
      const afterDate = new Date(formData[field.dateAfter]);
      if (currentDate <= afterDate) {
        const afterField = templates
          .flatMap(t => t.fields)
          .find(f => f.name === field.dateAfter);
        return `${field.label} must be after ${afterField?.label || field.dateAfter}`;
      }
    }

    if (field.dateBefore && formData[field.dateBefore]) {
      const beforeDate = new Date(formData[field.dateBefore]);
      if (currentDate >= beforeDate) {
        const beforeField = templates
          .flatMap(t => t.fields)
          .find(f => f.name === field.dateBefore);
        return `${field.label} must be before ${beforeField?.label || field.dateBefore}`;
      }
    }
  }

  return null;
}
