/**
 * Validate customer contact fields (Sinhala/English name, Sri Lankan phone formats, email).
 */
export const validateCustomerInputs = (form = {}) => {
  const errors = {}
  const name = form.fullName ? form.fullName.trim() : ''
  if (!name) {
    errors.fullName = 'Customer full name is required.'
  } else if (name.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.'
  } else if (!/\p{L}/u.test(name) || !/^[\p{L}\p{M}\s.'-]+$/u.test(name)) {
    errors.fullName = 'Name may only contain English or Sinhala letters, spaces, dots, and hyphens (no numbers or symbols).'
  }

  const normalizePhoneInput = (raw) => {
    let cleaned = raw.replace(/[\s\-.()]/g, '')
    if (cleaned.startsWith('+940')) cleaned = cleaned.slice(3)
    else if (cleaned.startsWith('+94')) cleaned = '0' + cleaned.slice(3)
    else if (cleaned.startsWith('00940')) cleaned = cleaned.slice(4)
    else if (cleaned.startsWith('0094')) cleaned = '0' + cleaned.slice(4)
    else if (cleaned.startsWith('940') && cleaned.length === 12) cleaned = cleaned.slice(2)
    else if (cleaned.startsWith('94') && cleaned.length === 11) cleaned = '0' + cleaned.slice(2)
    return cleaned
  }

  const phone = form.phone ? form.phone.trim() : ''
  if (!phone) {
    errors.phone = 'Customer primary phone number is required.'
  } else if (!/^[\d\s+\-.()]+$/.test(phone)) {
    errors.phone = 'Phone number contains invalid characters.'
  } else if (!/^0[1-9]\d{8}$/.test(normalizePhoneInput(phone))) {
    errors.phone = 'Enter a valid 10-digit Sri Lankan phone number (e.g. 077 123 4567, 011 234 5678, or +94 77 123 4567).'
  }

  const alt = form.alternatePhone ? form.alternatePhone.trim() : ''
  if (alt) {
    if (!/^[\d\s+\-.()]+$/.test(alt)) {
      errors.alternatePhone = 'Alternate phone contains invalid characters.'
    } else if (!/^0[1-9]\d{8}$/.test(normalizePhoneInput(alt))) {
      errors.alternatePhone = 'Enter a valid Sri Lankan alternate phone number.'
    }
  }

  const email = form.email ? form.email.trim() : ''
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please enter a valid email address (e.g. customer@example.com).'
  }

  return errors
}
