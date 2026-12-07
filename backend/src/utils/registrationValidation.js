export const REGEX_PATTERNS = {
  fullName: /^[A-Za-z][A-Za-z\s'-]{1,79}$/,
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  mobileIN: /^[6-9]\d{9}$/,
  mobileIntl: /^\d{7,15}$/,
  password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,64}$/,
  pincodeIN: /^[1-9]\d{5}$/,
  aadhaar: /^\d{12}$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
  gst: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  website: /^https?:\/\/([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/[^\s]*)?$/,
  address: /^[A-Za-z0-9\s,./#-]{5,250}$/,
  otp: /^\d{4,6}$/,
  dob: /^\d{4}-\d{2}-\d{2}$/,
};

/**
 * Returns the maximum eligible Date of Birth (YYYY-MM-DD) for 18+ years old,
 * calculated dynamically from the current date and handling leap-year birthdays.
 */
export const getMaxEligibleDob = (referenceDate = new Date()) => {
  const year = referenceDate.getFullYear() - 18;
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();
  const candidate = new Date(year, month, day);
  // Handle Feb 29 -> Feb 28 in non-leap years
  if (candidate.getMonth() !== month) {
    return new Date(year, month + 1, 0).toISOString().split('T')[0];
  }
  const yyyy = candidate.getFullYear();
  const mm = String(candidate.getMonth() + 1).padStart(2, '0');
  const dd = String(candidate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const validateDateOfBirth = (dobString, referenceDate = new Date()) => {
  const trimmed = String(dobString || '').trim();
  if (!trimmed) return 'Date of Birth is required.';
  if (!REGEX_PATTERNS.dob.test(trimmed)) {
    return 'Date of Birth must be in YYYY-MM-DD format.';
  }
  const [y, m, d] = trimmed.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return 'Please enter a valid calendar Date of Birth.';
  }

  const maxEligible = getMaxEligibleDob(referenceDate);
  if (trimmed > maxEligible) {
    return 'You must be at least 18 years old to register.';
  }
  return '';
};

export const validateRegistrationField = (field, value, context = {}) => {
  const trimmed = typeof value === 'string' ? value.trim() : value;

  switch (field) {
    case 'fullName': {
      if (!trimmed) return 'Full Name is required.';
      if (!REGEX_PATTERNS.fullName.test(trimmed)) {
        return 'Full Name must contain only letters, spaces, hyphens, or apostrophes (2–80 characters).';
      }
      return '';
    }
    case 'email': {
      if (!trimmed) return 'Email address is required.';
      if (!REGEX_PATTERNS.email.test(trimmed)) {
        return 'Please enter a valid email address.';
      }
      return '';
    }
    case 'mobile': {
      const digits = String(trimmed || '').replace(/[\s-]/g, '');
      if (!digits) return 'Mobile number is required.';
      const countryCode = context.countryCode || '+91';
      if (countryCode === '+91') {
        if (!REGEX_PATTERNS.mobileIN.test(digits)) {
          return 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
        }
      } else if (!REGEX_PATTERNS.mobileIntl.test(digits)) {
        return 'Enter a valid mobile number (7–15 digits).';
      }
      return '';
    }
    case 'password': {
      if (!value || !String(value).trim()) return 'Password is required.';
      if (!REGEX_PATTERNS.password.test(String(value))) {
        return 'Password must be 8–64 characters with uppercase, lowercase, number, and special character.';
      }
      return '';
    }
    case 'confirmPassword': {
      if (!value) return 'Please confirm your password.';
      if (String(value) !== String(context.password || '')) {
        return 'Passwords do not match.';
      }
      return '';
    }
    case 'dob':
      return validateDateOfBirth(trimmed, context.referenceDate);
    case 'pincode': {
      if (!trimmed) return '';
      if (!REGEX_PATTERNS.pincodeIN.test(String(trimmed))) {
        return 'Pincode must be a valid 6-digit Indian pincode.';
      }
      return '';
    }
    case 'aadhaar': {
      if (!trimmed) return '';
      if (!REGEX_PATTERNS.aadhaar.test(String(trimmed).replace(/\s/g, ''))) {
        return 'Aadhaar Number must be exactly 12 digits.';
      }
      return '';
    }
    case 'pan': {
      if (!trimmed) return '';
      if (!REGEX_PATTERNS.pan.test(String(trimmed).toUpperCase())) {
        return 'PAN Number must follow the standard format (e.g., ABCDE1234F).';
      }
      return '';
    }
    case 'gst': {
      if (!trimmed) return '';
      if (!REGEX_PATTERNS.gst.test(String(trimmed).toUpperCase())) {
        return 'GST Number must be a valid 15-character GSTIN.';
      }
      return '';
    }
    case 'website': {
      if (!trimmed) return '';
      if (!REGEX_PATTERNS.website.test(String(trimmed))) {
        return 'Website URL must start with http:// or https:// and be a valid domain.';
      }
      return '';
    }
    case 'address': {
      if (!trimmed) return '';
      if (!REGEX_PATTERNS.address.test(String(trimmed))) {
        return 'Address must be 5–250 characters using letters, numbers, spaces, and , . / # -.';
      }
      return '';
    }
    case 'otp': {
      if (!trimmed) return 'OTP is required.';
      if (!REGEX_PATTERNS.otp.test(String(trimmed))) {
        return 'OTP must be 4–6 digits.';
      }
      return '';
    }
    default:
      return '';
  }
};
