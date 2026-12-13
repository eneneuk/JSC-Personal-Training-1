import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Cookie,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BootstrapAuthStatus,
  claimInitialCoreAccountPassword,
  completeNewClientRegistrationWithPassword,
  completePasswordResetWithNewPassword,
  DEFAULT_FREE_USER_EMAIL,
  DEFAULT_FREE_USER_UID,
  DetectedEmailAuthAction,
  getActiveUserAccessTier,
  getServerAuthBootstrapStatus,
  isValidEmailAddress,
  logOutUser,
  MIN_AUTH_PASSWORD_LENGTH,
  requestForgotPasswordEmail,
  requestNewClientRegistrationEmail,
  signInWithEmailAndPasswordAccount,
  UserAccessTier,
  verifyEmailCodeOnServer,
  verifyPasswordResetEmailLink,
  verifyRegistrationTokenOnServer,
} from '../firebase';
import {
  getKnownRegisteredUserLocalHint,
  getRegisteredUserCookieInfo,
} from '../utils/registeredUserCookie';
import { markRegisteredAndAcceptedTerms } from './LegalAndCookiesManager';
import { GoogleCloudSecurityAssurance } from './GoogleCloudSecurityAssurance';
import {
  autoApprove7DayAccessOnEmailConfirmed,
  ensureStandardSignup7DayTrialRecord,
  evaluateUserFitnessTracker2Access,
} from '../utils/fitnessTracker2Access';

export type AuthModalInitialMode =
  | 'signin'
  | 'register'
  | 'verify_email'
  | 'complete_registration'
  | 'forgot_password'
  | 'reset_password';

interface UserAuthModalProps {
  isOpen: boolean;
  initialMode?: AuthModalInitialMode;
  pendingEmailAction?: DetectedEmailAuthAction | null;
  onClearPendingEmailAction?: () => void;
  currentUser: User | null;
  currentAccessTier?: UserAccessTier;
  isRecognisedByCookie: boolean;
  onClose: () => void;
  onAuthSuccess: (user: User, message: string, tier?: UserAccessTier) => void;
  onRegisteredPendingConfirmation?: (email: string, displayName: string) => void;
  onCookieCleared?: () => void;
  onSignedOut?: () => void;
}

export const UserAuthModal: React.FC<UserAuthModalProps> = ({
  isOpen,
  initialMode = 'signin',
  pendingEmailAction = null,
  onClearPendingEmailAction,
  currentUser,
  currentAccessTier,
  isRecognisedByCookie,
  onClose,
  onAuthSuccess,
  onRegisteredPendingConfirmation,
  onCookieCleared,
  onSignedOut,
}) => {
  const [mode, setMode] = useState<AuthModalInitialMode>(initialMode);
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);

  // Email-link completion state
  const [activeServerToken, setActiveServerToken] = useState<string | undefined>(undefined);
  const [activeFirebaseEmailLinkUrl, setActiveFirebaseEmailLinkUrl] = useState<string | undefined>(
    undefined
  );
  const [activeFirebaseOobCode, setActiveFirebaseOobCode] = useState<string | undefined>(undefined);
  const [emailLinkValidated, setEmailLinkValidated] = useState<boolean>(false);
  const [verificationCode, setVerificationCode] = useState<string>('');
  const [forgotResetEmailSent, setForgotResetEmailSent] = useState<boolean>(false);
  const [needsEmailSetupGuide, setNeedsEmailSetupGuide] = useState<boolean>(false);
  const [showFirebaseConsoleGuide, setShowFirebaseConsoleGuide] = useState<boolean>(false);

  // First-run initial password setup (only displayed if core accounts have no password hash yet)
  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapAuthStatus | null>(null);
  const [showBootstrapForm, setShowBootstrapForm] = useState<boolean>(false);
  const [bootstrapEmail, setBootstrapEmail] = useState<string>('');
  const [bootstrapPassword, setBootstrapPassword] = useState<string>('');
  const [bootstrapConfirmPassword, setBootstrapConfirmPassword] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Check first-run core account setup status when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void getServerAuthBootstrapStatus().then((status) => {
      if (cancelled) return;
      setBootstrapStatus(status);
      if (status.needsBootstrap && status.unclaimedEmails.length > 0) {
        setShowBootstrapForm(true);
        if (!bootstrapEmail || !status.unclaimedEmails.some((u) => u.email === bootstrapEmail)) {
          const preferred =
            status.unclaimedEmails.find((u) => u.accessTier === 'developer') ||
            status.unclaimedEmails.find((u) => u.accessTier === 'admin') ||
            status.unclaimedEmails[0];
          setBootstrapEmail(preferred.email);
        }
      } else {
        setShowBootstrapForm(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Synchronize modal mode & verify incoming email action links
  useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    setInfoMessage(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setVerificationCode('');
    setForgotResetEmailSent(false);
    setNeedsEmailSetupGuide(false);

    if (pendingEmailAction) {
      if (pendingEmailAction.type === 'complete_registration') {
        setMode('complete_registration');
        setActiveServerToken(pendingEmailAction.serverToken);
        setActiveFirebaseEmailLinkUrl(pendingEmailAction.firebaseEmailLinkUrl);
        setActiveFirebaseOobCode(undefined);
        setEmail(pendingEmailAction.email || '');
        setFullName(pendingEmailAction.displayName || '');

        if (pendingEmailAction.source === 'server' && pendingEmailAction.serverToken) {
          setEmailLinkValidated(false);
          setIsSubmitting(true);
          void verifyRegistrationTokenOnServer(pendingEmailAction.serverToken)
            .then((verified) => {
              setEmail(verified.email);
              setFullName(verified.displayName);
              setEmailLinkValidated(true);
              autoApprove7DayAccessOnEmailConfirmed({
                email: verified.email,
                displayName: verified.displayName,
              });
              setInfoMessage(
                `Email address (${verified.email}) verified and your 7-Day Free Access has been automatically approved! Enter your desired password twice below to finish setting up your account.`
              );
            })
            .catch((err) => {
              setEmailLinkValidated(false);
              setErrorMessage(
                err instanceof Error
                  ? err.message
                  : 'This registration link is invalid or has expired. Please register again.'
              );
            })
            .finally(() => setIsSubmitting(false));
        } else {
          setEmailLinkValidated(true);
          if (pendingEmailAction.email) {
            autoApprove7DayAccessOnEmailConfirmed({
              email: pendingEmailAction.email,
              displayName: pendingEmailAction.displayName,
            });
          }
          setInfoMessage(
            pendingEmailAction.email
              ? `Email verification link confirmed for ${pendingEmailAction.email} and your 7-Day Free Access has been automatically approved! Enter your desired password twice below to complete registration.`
              : 'Email verification link detected. Confirm your email address and enter your desired password twice below to complete registration.'
          );
        }
        return;
      }

      if (pendingEmailAction.type === 'reset_password') {
        setMode('reset_password');
        setActiveServerToken(pendingEmailAction.serverToken);
        setActiveFirebaseOobCode(pendingEmailAction.firebaseOobCode);
        setActiveFirebaseEmailLinkUrl(undefined);
        setEmailLinkValidated(false);
        setIsSubmitting(true);
        void verifyPasswordResetEmailLink({
          serverToken: pendingEmailAction.serverToken,
          firebaseOobCode: pendingEmailAction.firebaseOobCode,
        })
          .then((verified) => {
            setEmail(verified.email);
            setEmailLinkValidated(true);
            setInfoMessage(
              `Password reset link verified for ${verified.email}. Enter your new password twice below.`
            );
          })
          .catch((err) => {
            setEmailLinkValidated(false);
            setErrorMessage(
              err instanceof Error
                ? err.message
                : 'This password reset link is invalid or has expired. Please request a new reset email.'
            );
          })
          .finally(() => setIsSubmitting(false));
        return;
      }

      if (pendingEmailAction.type === 'password_reset_done') {
        setMode('signin');
        setInfoMessage(
          'Your password has been reset. Please sign in below with your email address and new password.'
        );
        onClearPendingEmailAction?.();
        return;
      }
    }

    setMode(initialMode);
    setEmail('');
    setActiveServerToken(undefined);
    setActiveFirebaseEmailLinkUrl(undefined);
    setActiveFirebaseOobCode(undefined);
    setEmailLinkValidated(false);
    const cookieInfo = getRegisteredUserCookieInfo();
    if (cookieInfo.displayName && !fullName) {
      setFullName(cookieInfo.displayName);
    }
  }, [isOpen, initialMode, pendingEmailAction]);

  if (!isOpen) return null;

  const cookieInfo = getRegisteredUserCookieInfo();
  const localHint = getKnownRegisteredUserLocalHint();
  const isActuallySignedIn = Boolean(
    currentUser &&
      currentUser.uid !== DEFAULT_FREE_USER_UID &&
      currentUser.email?.toLowerCase() !== DEFAULT_FREE_USER_EMAIL
  );
  const resolvedCurrentTier: UserAccessTier =
    currentAccessTier || getActiveUserAccessTier(currentUser);

  const passwordsEntered = password.length > 0 && confirmPassword.length > 0;
  const passwordsMatch = passwordsEntered && password === confirmPassword;

  // Step 1: New Client Registration -> Send System Verification Email (NO password set yet)
  const handleRequestRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setNeedsEmailSetupGuide(false);

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!fullName.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage(
        'Please accept the Terms & Conditions, Data Protection Policy, and Cookies Policy to register your account.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestNewClientRegistrationEmail(cleanEmail, fullName.trim(), true);
      markRegisteredAndAcceptedTerms();
      setEmail(result.email);
      setNeedsEmailSetupGuide(result.needsEmailProviderSetup);
      if (result.needsEmailProviderSetup) {
        setShowFirebaseConsoleGuide(true);
      }
      setMode('verify_email');
      setInfoMessage(result.message);
      if (onRegisteredPendingConfirmation) {
        onRegisteredPendingConfirmation(result.email, result.displayName);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to send registration email. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendRegistrationEmail = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setIsSubmitting(true);
    try {
      const result = await requestNewClientRegistrationEmail(
        email.trim().toLowerCase(),
        fullName.trim() || email.split('@')[0] || 'Collett PT Member',
        true
      );
      setNeedsEmailSetupGuide(result.needsEmailProviderSetup);
      setVerificationCode('');
      setInfoMessage(result.message);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to resend registration verification email.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyRegistrationCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    const targetEmail = (email || cookieInfo.email || '').trim().toLowerCase();
    const cleanCode = verificationCode.replace(/\D+/g, '').slice(0, 6);
    if (!isValidEmailAddress(targetEmail)) {
      setErrorMessage('Please enter the email address you registered with.');
      return;
    }
    if (cleanCode.length !== 6) {
      setErrorMessage('Please enter the 6-digit verification code from your email.');
      return;
    }

    setIsSubmitting(true);
    try {
      const verified = await verifyEmailCodeOnServer({
        email: targetEmail,
        code: cleanCode,
        purpose: 'registration',
      });
      setActiveServerToken(verified.token);
      setActiveFirebaseEmailLinkUrl(undefined);
      setActiveFirebaseOobCode(undefined);
      setEmail(verified.email);
      setFullName(verified.displayName);
      setEmailLinkValidated(true);
      setVerificationCode('');
      autoApprove7DayAccessOnEmailConfirmed({
        email: verified.email,
        displayName: verified.displayName,
      });
      setMode('complete_registration');
      setInfoMessage(
        `Email address (${verified.email}) verified and your 7-Day Free Access has been automatically approved! Enter your desired password twice below to finish setting up your account.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to verify code. Please check the 6-digit code in your email and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2: Complete Registration from System Email Link -> Enter Desired Password Twice -> Set Password
  const handleCompleteRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!isValidEmailAddress(email)) {
      setErrorMessage('Please confirm the email address used for registration.');
      return;
    }
    if (password.length < MIN_AUTH_PASSWORD_LENGTH) {
      setErrorMessage(`Password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters long.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please enter your desired password twice accurately.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await completeNewClientRegistrationWithPassword({
        email: email.trim().toLowerCase(),
        displayName: fullName.trim() || email.split('@')[0],
        password,
        confirmPassword,
        serverToken: activeServerToken,
        firebaseEmailLinkUrl: activeFirebaseEmailLinkUrl,
      });
      if (res.accessTier === 'free') {
        ensureStandardSignup7DayTrialRecord({
          uid: res.user.uid,
          email: res.user.email || email.trim().toLowerCase(),
          displayName: res.user.displayName || fullName.trim() || email.split('@')[0],
          grantedAtMs: res.freeTrialGrantedAt,
          expiresAtMs: res.freeTrialExpiresAt,
        });
      }
      markRegisteredAndAcceptedTerms();
      onClearPendingEmailAction?.();
      onAuthSuccess(res.user, res.message, res.accessTier);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to complete registration. Your verification link may have expired.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Email & Password Sign In ONLY (NO usernames)
  const handleEmailSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      setErrorMessage(
        'Please enter a valid email address. Only email and password login is supported.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await signInWithEmailAndPasswordAccount(cleanEmail, password);
      const tier = res.accessTier || getActiveUserAccessTier(res.user);
      if (tier === 'free') {
        autoApprove7DayAccessOnEmailConfirmed({
          uid: res.user.uid,
          email: res.user.email || cleanEmail,
          displayName: res.user.displayName || cleanEmail.split('@')[0],
          grantedAtMs: res.freeTrialGrantedAt,
          expiresAtMs: res.freeTrialExpiresAt,
        });
      }
      const tierLabel =
        tier === 'developer'
          ? 'Developer Access'
          : tier === 'admin'
            ? 'Trainer Admin Access'
            : tier === 'paid'
              ? 'Paid Member Access'
              : tier === 'paying_user'
                ? 'Subscriber Access'
                : 'Member Access';
      let loginSuccessMessage = `Signed in as ${res.user.displayName || res.user.email || 'Member'} · [${tierLabel}].`;
      if (tier === 'free') {
        const trialEval = evaluateUserFitnessTracker2Access({
          uid: res.user.uid,
          email: res.user.email || cleanEmail,
          accessTier: tier,
          cookieRecognisedEmail: res.user.email || cleanEmail,
        });
        if (trialEval.reason === 'free_14_day_trial_active') {
          const expiresAt = trialEval.activeRequest?.expiresAtMs;
          const daysLeft = expiresAt
            ? Math.max(1, Math.ceil((expiresAt - Date.now()) / (24 * 60 * 60 * 1000)))
            : 7;
          loginSuccessMessage = `Welcome back, ${res.user.displayName || res.user.email || 'Member'}! You have Free 7-Day Access (${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} remaining) to the AI Meal Scanner and AI Meal Planner.`;
        }
      }
      onAuthSuccess(res.user, loginSuccessMessage, tier);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Sign-in failed. Please check your email and password.';
      setErrorMessage(msg);
      if (msg.toLowerCase().includes('first-run') || msg.toLowerCase().includes('no password has been set')) {
        setBootstrapEmail(cleanEmail);
        if (password.length >= MIN_AUTH_PASSWORD_LENGTH) {
          setBootstrapPassword(password);
        }
        setShowBootstrapForm(true);
        void getServerAuthBootstrapStatus().then((status) => {
          setBootstrapStatus(status);
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Forgot My Password Step 1: Clarify email & send system password reset email
  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setNeedsEmailSetupGuide(false);

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      setErrorMessage('Please enter a valid email address so we can send your reset email.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestForgotPasswordEmail(cleanEmail);
      setNeedsEmailSetupGuide(result.needsEmailProviderSetup);
      if (result.needsEmailProviderSetup) {
        setShowFirebaseConsoleGuide(true);
      }
      setForgotResetEmailSent(true);
      setVerificationCode('');
      setInfoMessage(result.message);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to send password reset email. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyResetCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = verificationCode.replace(/\D+/g, '').slice(0, 6);
    if (!isValidEmailAddress(cleanEmail)) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }
    if (cleanCode.length !== 6) {
      setErrorMessage('Please enter the 6-digit password reset code from your email.');
      return;
    }
    setIsSubmitting(true);
    try {
      const verified = await verifyEmailCodeOnServer({
        email: cleanEmail,
        code: cleanCode,
        purpose: 'password_reset',
      });
      setActiveServerToken(verified.token);
      setActiveFirebaseOobCode(undefined);
      setActiveFirebaseEmailLinkUrl(undefined);
      setEmail(verified.email);
      setEmailLinkValidated(true);
      setVerificationCode('');
      setMode('reset_password');
      setInfoMessage(
        `Reset code verified for ${verified.email}. Enter your new password twice below.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to verify reset code. Please check your email and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Forgot My Password Step 2: Enter new password twice from system reset email link
  const handleCompletePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (password.length < MIN_AUTH_PASSWORD_LENGTH) {
      setErrorMessage(`New password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters long.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please enter your new password twice accurately.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await completePasswordResetWithNewPassword({
        password,
        confirmPassword,
        serverToken: activeServerToken,
        firebaseOobCode: activeFirebaseOobCode,
      });
      onClearPendingEmailAction?.();
      setActiveServerToken(undefined);
      setActiveFirebaseOobCode(undefined);
      setPassword('');
      setConfirmPassword('');
      if (res.email) setEmail(res.email);
      setMode('signin');
      setInfoMessage(res.message);
      void getServerAuthBootstrapStatus().then((status) => setBootstrapStatus(status));
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not reset password. Your reset link may have expired.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // First-run initial password claim for unclaimed core accounts
  const handleBootstrapClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (bootstrapPassword.length < MIN_AUTH_PASSWORD_LENGTH) {
      setErrorMessage(`Password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters long.`);
      return;
    }
    if (bootstrapPassword !== bootstrapConfirmPassword) {
      setErrorMessage('Passwords do not match. Please enter your password twice accurately.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await claimInitialCoreAccountPassword(
        bootstrapEmail,
        bootstrapPassword,
        bootstrapConfirmPassword
      );
      setShowBootstrapForm(false);
      setBootstrapPassword('');
      setBootstrapConfirmPassword('');
      void getServerAuthBootstrapStatus().then((status) => setBootstrapStatus(status));
      onAuthSuccess(res.user, res.message, res.accessTier);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to save initial account password.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOutClick = async () => {
    await logOutUser();
    if (onSignedOut) {
      onSignedOut();
    }
    setInfoMessage(
      'You have signed out. Enter your email address and password below anytime to sign back in.'
    );
  };

  const modalTitle =
    mode === 'register'
      ? 'Register New Client Account'
      : mode === 'verify_email'
        ? 'Check Your Email to Complete Registration'
        : mode === 'complete_registration'
          ? 'Set Your Account Password'
          : mode === 'forgot_password'
            ? 'Forgot My Password'
            : mode === 'reset_password'
              ? 'Reset Your Password'
              : 'Sign In to Your Account';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-auth-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border-2 border-slate-900 rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl my-auto"
      >
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-rose-400 font-semibold">
                JSC PT &amp; Performance · Email &amp; Password Access
              </p>
              <h2
                id="user-auth-modal-title"
                className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white"
              >
                {modalTitle}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <span>Close</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs (Sign In / Register New Client) */}
        {mode !== 'complete_registration' && mode !== 'reset_password' && (
          <div className="px-5 py-3 bg-slate-100 border-b border-slate-200 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              className={`py-2 px-3 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'signin' || mode === 'forgot_password'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              className={`py-2 px-3 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'register' || mode === 'verify_email'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register New Client</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <GoogleCloudSecurityAssurance variant="compact" />

          {/* Current Access Status Strip */}
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-emerald-950">
                  {!isActuallySignedIn
                    ? 'Current Status: Not Signed In'
                    : `Signed in as ${currentUser?.displayName || currentUser?.email}`}
                </p>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                    resolvedCurrentTier === 'developer'
                      ? 'bg-indigo-600 text-white'
                      : resolvedCurrentTier === 'admin'
                        ? 'bg-rose-600 text-white'
                        : resolvedCurrentTier === 'paid'
                          ? 'bg-emerald-700 text-white'
                          : resolvedCurrentTier === 'paying_user'
                            ? 'bg-amber-400 text-slate-950'
                            : isActuallySignedIn
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {resolvedCurrentTier === 'developer'
                    ? 'Developer Access'
                    : resolvedCurrentTier === 'admin'
                      ? 'Trainer Admin'
                      : resolvedCurrentTier === 'paid'
                        ? 'Paying Client (PT · Unlimited)'
                        : resolvedCurrentTier === 'paying_user'
                          ? 'Paying User (£12.99/mo · Unlimited)'
                          : isActuallySignedIn
                            ? 'Registered Member'
                            : 'Guest Visitor'}
                </span>
              </div>
              <p className="text-emerald-800 text-[11px]">
                {!isActuallySignedIn
                  ? 'Sign in with your email address and password, or register as a new client.'
                  : `${currentUser?.email} · Click Sign Out anytime to end your session.`}
              </p>
            </div>
            {isActuallySignedIn && (
              <button
                type="button"
                onClick={handleSignOutClick}
                className="px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>

          {/* Error & Info Messages */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
              {errorMessage}
            </div>
          )}
          {infoMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
              {infoMessage}
            </div>
          )}

          {/* MODE 1: EMAIL & PASSWORD SIGN IN ONLY (NO USERNAMES) */}
          {mode === 'signin' && (
            <div className="space-y-4">
              <form
                onSubmit={handleEmailSignInSubmit}
                className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
              >
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">
                    Sign In with Email &amp; Password
                  </h3>
                  <p className="text-xs text-slate-600">
                    Enter your registered email address and password. Your account privileges are
                    applied automatically once signed in.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot_password');
                          setErrorMessage(null);
                          setInfoMessage(null);
                        }}
                        className="text-xs font-semibold text-rose-700 hover:text-rose-800 underline cursor-pointer"
                      >
                        Forgot My Password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  {isSubmitting ? 'Signing In...' : 'Sign In'}
                </button>
              </form>

              {/* Dedicated Forgot My Password Callout Box */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-amber-950">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Can&rsquo;t remember your password?</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot_password');
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-amber-950 bg-amber-200/80 hover:bg-amber-300/90 rounded-lg transition-colors cursor-pointer"
                >
                  Forgot My Password
                </button>
              </div>

              {/* First-Run Initial Password Setup for unclaimed core accounts */}
              {bootstrapStatus?.needsBootstrap && bootstrapStatus.unclaimedEmails.length > 0 && (
                <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span>First-Run Account Password Setup</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBootstrapForm((prev) => !prev)}
                      className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                    >
                      {showBootstrapForm ? 'Hide Setup' : 'Set Initial Password'}
                    </button>
                  </div>
                  <p className="text-[11px] text-indigo-900 leading-relaxed">
                    One or more core accounts do not have a password saved yet. Claim an initial
                    password once below (or configure initial passwords in Settings &rarr; Secrets).
                    Once saved, this setup locks permanently for that account.
                  </p>
                  {showBootstrapForm && (
                    <form onSubmit={handleBootstrapClaimSubmit} className="space-y-3 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-indigo-950 mb-1">
                          Account Email Address
                        </label>
                        <select
                          value={bootstrapEmail}
                          onChange={(e) => setBootstrapEmail(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-900"
                        >
                          {bootstrapStatus.unclaimedEmails.map((item) => (
                            <option key={item.email} value={item.email}>
                              {item.email} ({item.accessTier})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-indigo-950 mb-1">
                            New Password (min {MIN_AUTH_PASSWORD_LENGTH} chars)
                          </label>
                          <input
                            type="password"
                            required
                            minLength={MIN_AUTH_PASSWORD_LENGTH}
                            value={bootstrapPassword}
                            onChange={(e) => setBootstrapPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-3 py-2 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-indigo-950 mb-1">
                            Confirm Password
                          </label>
                          <input
                            type="password"
                            required
                            minLength={MIN_AUTH_PASSWORD_LENGTH}
                            value={bootstrapConfirmPassword}
                            onChange={(e) => setBootstrapConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-3 py-2 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-900"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 px-4 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                      >
                        {isSubmitting ? 'Saving Password...' : 'Save Initial Password & Sign In'}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MODE 2: REGISTER NEW CLIENT — STEP 1 (VERIFY EMAIL OWNERSHIP FIRST) */}
          {mode === 'register' && (
            <form onSubmit={handleRequestRegistrationSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-xs font-bold text-slate-900">
                  Step 1 of 2 · Verify Your Email Address
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Enter your name and email address below. We will send a verification email to
                  confirm the address belongs to you — click the link inside that email to enter
                  your desired password twice and complete registration.
                </p>
                <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                  Includes free 7-day access to the AI Meal Scanner and AI Meal Planner automatically
                  once you set your password and log in.
                </p>
              </div>

              <div>
                <label
                  htmlFor="register-fullname"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Your Full Name
                </label>
                <input
                  id="register-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Alex Taylor"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="register-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Email Address
                </label>
                <input
                  id="register-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  I accept the JSC PT &amp; Performance <strong>Terms &amp; Conditions</strong>,{' '}
                  <strong>Data Protection Policy</strong>, and <strong>Cookies Policy</strong>.
                </span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 px-4 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSubmitting
                  ? 'Sending Verification Email...'
                  : 'Send Verification Email to Complete Registration'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setInfoMessage(null);
                    setMode('verify_email');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Already received a 6-digit verification code? Enter it here
                </button>
              </div>
            </form>
          )}

          {/* MODE 3: CHECK EMAIL INBOX NOTICE (AFTER REGISTRATION REQUEST) */}
          {mode === 'verify_email' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-950 uppercase font-mono">
                  <Mail className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Verification Email Dispatched</span>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  We have sent a verification email
                  {email || cookieInfo.email ? (
                    <>
                      {' '}
                      to <strong className="font-mono">{email || cookieInfo.email}</strong>
                    </>
                  ) : null}
                  . Click the <strong>Complete Registration &amp; Set Password</strong> button in
                  the email, OR enter the <strong>6-digit verification code</strong> from the email
                  below to set your password right here.
                </p>
                {needsEmailSetupGuide && (
                  <p className="text-[11px] text-rose-800 font-medium leading-relaxed">
                    Automated email delivery is not active yet. Expand the Admin Setup Guide below
                    to connect your Gmail account in 1 click.
                  </p>
                )}
              </div>

              <form
                onSubmit={handleVerifyRegistrationCodeSubmit}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div>
                  <label
                    htmlFor="verify-reg-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="verify-reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email || cookieInfo.email || ''}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="verify-reg-code"
                    className="block text-xs font-bold text-slate-800 mb-1"
                  >
                    Enter 6-Digit Verification Code from Your Email
                  </label>
                  <input
                    id="verify-reg-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={verificationCode}
                    onChange={(e) =>
                      setVerificationCode(e.target.value.replace(/\D+/g, '').slice(0, 6))
                    }
                    placeholder="e.g. 482917"
                    className="w-full px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.3em] font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting || verificationCode.length !== 6}
                  className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Verifying Code...' : 'Verify Code & Set My Password'}
                </button>
              </form>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleResendRegistrationEmail()}
                  className="flex-1 py-2.5 px-4 text-xs font-bold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Resending...' : 'Resend Verification Email'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMessage(null);
                  }}
                  className="py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            </div>
          )}

          {/* MODE 4: COMPLETE REGISTRATION FROM SYSTEM EMAIL LINK (ENTER PASSWORD TWICE) */}
          {mode === 'complete_registration' && (
            <form onSubmit={handleCompleteRegistrationSubmit} className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-950 uppercase font-mono">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Step 2 of 2 · Email Ownership Verified</span>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Choose your account password below and enter it twice to confirm accuracy. As soon
                  as you save your password and log in, your standard{' '}
                  <strong>7 days of free access</strong> to the <strong>AI Meal Scanner</strong> and{' '}
                  <strong>AI Meal Planner</strong> unlocks automatically.
                </p>
              </div>

              <div>
                <label
                  htmlFor="complete-reg-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Verified Email Address
                </label>
                <input
                  id="complete-reg-email"
                  type="email"
                  required
                  readOnly={Boolean(activeServerToken && email)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Confirm your email address"
                  className={`w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 ${
                    activeServerToken && email ? 'bg-slate-100 text-slate-700' : 'bg-white'
                  }`}
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="complete-reg-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Create Password (minimum {MIN_AUTH_PASSWORD_LENGTH} characters)
                  </label>
                  <div className="relative">
                    <input
                      id="complete-reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={MIN_AUTH_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your desired password"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="complete-reg-confirm-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Re-enter Password to Confirm
                  </label>
                  <div className="relative">
                    <input
                      id="complete-reg-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={MIN_AUTH_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your desired password"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {passwordsEntered && (
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        passwordsMatch ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {passwordsMatch ? 'Passwords match.' : 'Passwords do not match yet.'}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !emailLinkValidated}
                className="w-full py-3 px-4 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSubmitting
                  ? 'Setting Password & Activating Account...'
                  : 'Set Password & Complete Registration'}
              </button>
            </form>
          )}

          {/* MODE 5: FORGOT MY PASSWORD — CLARIFY EMAIL & SEND SYSTEM RESET EMAIL */}
          {mode === 'forgot_password' && (
            <div className="space-y-4">
              <form
                onSubmit={handleForgotPasswordSubmit}
                className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
              >
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">Reset Your Password by Email</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Please clarify the email address registered to your account below. We will send
                    you a system email with a secure link and 6-digit code allowing you to reset your
                    password.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="forgot-password-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Confirm Your Email Address
                  </label>
                  <input
                    id="forgot-password-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 py-3 px-4 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Sending Reset Email...' : 'Send Password Reset Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                    className="py-3 px-4 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>
                </div>
              </form>

              {forgotResetEmailSent && (
                <form
                  onSubmit={handleVerifyResetCodeSubmit}
                  className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="verify-reset-code"
                      className="block text-xs font-bold text-slate-800 mb-1"
                    >
                      Have your 6-digit reset code? Enter it here:
                    </label>
                    <input
                      id="verify-reset-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={verificationCode}
                      onChange={(e) =>
                        setVerificationCode(e.target.value.replace(/\D+/g, '').slice(0, 6))
                      }
                      placeholder="e.g. 482917"
                      className="w-full px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.3em] font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting || verificationCode.length !== 6}
                    className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Verifying Reset Code...' : 'Verify Code & Choose New Password'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* MODE 6: RESET PASSWORD FROM SYSTEM EMAIL LINK (ENTER NEW PASSWORD TWICE) */}
          {mode === 'reset_password' && (
            <form onSubmit={handleCompletePasswordResetSubmit} className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-950 uppercase font-mono">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Choose a New Password</span>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  {email
                    ? `Resetting password for ${email}. Enter your new password twice below to confirm.`
                    : 'Enter your new password twice below to reset your account password.'}
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    New Password (minimum {MIN_AUTH_PASSWORD_LENGTH} characters)
                  </label>
                  <div className="relative">
                    <input
                      id="reset-new-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={MIN_AUTH_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your new password"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Re-enter New Password to Confirm
                  </label>
                  <div className="relative">
                    <input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={MIN_AUTH_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {passwordsEntered && (
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        passwordsMatch ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {passwordsMatch ? 'Passwords match.' : 'Passwords do not match yet.'}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !emailLinkValidated}
                className="w-full py-3 px-4 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSubmitting ? 'Saving New Password...' : 'Save New Password'}
              </button>
            </form>
          )}

          {/* Cookie Recognition Status & Admin Email Setup Guide */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Cookie className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    Registered User Cookie:{' '}
                    {isRecognisedByCookie ? (
                      <span className="text-emerald-700">
                        Active ({cookieInfo.email || 'Recognised'})
                      </span>
                    ) : (
                      <span className="text-amber-700">Not Set / Cookies Cleared</span>
                    )}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                {isRecognisedByCookie ? (
                  <>
                    Because this browser has a valid registered-user cookie, the{' '}
                    <strong className="text-slate-900">
                      &ldquo;Book Free Consultation&rdquo;
                    </strong>{' '}
                    button and section are hidden even when you are signed out. Clearing your
                    cookies immediately restores them.
                  </>
                ) : localHint.probablyRegistered ? (
                  <>
                    Your browser cookies were cleared. The{' '}
                    <strong className="text-slate-900">
                      &ldquo;Book Free Consultation&rdquo;
                    </strong>{' '}
                    button and section are currently visible.
                  </>
                ) : (
                  <>
                    New visitor (no registration cookie detected). The{' '}
                    <strong className="text-slate-900">
                      &ldquo;Book Free Consultation&rdquo;
                    </strong>{' '}
                    button and section are currently visible.
                  </>
                )}
              </p>
            </div>

            {/* Expandable Firebase Console & System Email Setup Guide */}
            <div className="text-xs">
              <button
                type="button"
                onClick={() => setShowFirebaseConsoleGuide((prev) => !prev)}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {showFirebaseConsoleGuide
                    ? 'Hide Email Auth & System Email Setup Guide'
                    : 'Admin Guide: Enabling Email/Password & System Emails'}
                </span>
              </button>

              {showFirebaseConsoleGuide && (
                <div className="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-2">
                  <p className="font-semibold text-slate-800">
                    Option 1 (Fastest — Use Your Google Synced Account in the Admin Panel):
                  </p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>
                      Open the <strong>Admin Panel &rarr; Gmail Inbox &amp; Sent Messages</strong>{' '}
                      section and click <strong>Sign in with Google (jsc.pt.performance@gmail.com)</strong>.
                    </li>
                    <li>
                      Click <strong>Activate Registration Emails</strong> and confirm. New user
                      registration &amp; password-setup links will immediately send from{' '}
                      <strong>jsc.pt.performance@gmail.com</strong> (or your synced Google account).
                    </li>
                  </ol>
                  <p className="font-semibold text-slate-800 pt-1">
                    Option 2 (Permanent 24/7 Delivery from jsc.pt.performance@gmail.com):
                  </p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>
                      Open{' '}
                      <a
                        href="https://myaccount.google.com/apppasswords"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-rose-700 underline"
                      >
                        Google App Passwords
                      </a>{' '}
                      while signed into <strong>jsc.pt.performance@gmail.com</strong> (enable 2-Step
                      Verification first if prompted), create an App Password named{' '}
                      <strong>Collett PT</strong>, and copy the 16-letter code.
                    </li>
                    <li>
                      In AI Studio <strong>Settings &rarr; Secrets</strong>, add{' '}
                      <code className="font-mono">GMAIL_APP_PASSWORD</code> with that 16-letter code
                      (<code className="font-mono">GMAIL_USER</code> defaults to{' '}
                      <strong>jsc.pt.performance@gmail.com</strong> automatically).
                    </li>
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
