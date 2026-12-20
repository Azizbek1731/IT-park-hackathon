/**
 * Accounts behind the "Demo" buttons on the sign-in page: the sample patient
 * (with twelve days of sample history) and the doctor that patient chose.
 * They have no password and no real phone number; DEMO_LOGIN=off switches the buttons off.
 */
export const DEMO_PATIENT_USER_ID = "00000000-0000-4000-8000-0000000d0001";
export const DEMO_DOCTOR_USER_ID = "00000000-0000-4000-8000-0000000d0002";

export const isDemoUser = (id: string) => id === DEMO_PATIENT_USER_ID || id === DEMO_DOCTOR_USER_ID;

export const isDemoLoginEnabled = () => process.env.DEMO_LOGIN !== "off";
