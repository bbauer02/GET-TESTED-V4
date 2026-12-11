'use client';

import { z } from 'zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { varAlpha } from 'minimal-shared/utils';
import { useBoolean } from 'minimal-shared/hooks';
import { zodResolver } from '@hookform/resolvers/zod';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Step from '@mui/material/Step';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Stepper from '@mui/material/Stepper';
import MenuItem from '@mui/material/MenuItem';
import StepLabel from '@mui/material/StepLabel';
import Container from '@mui/material/Container';
import { useTheme } from '@mui/material/styles';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';
import InputAdornment from '@mui/material/InputAdornment';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import axios, { endpoints } from 'src/lib/axios';

import { toast } from 'src/components/snackbar';
import { Iconify } from 'src/components/iconify';
import { Form, Field } from 'src/components/hook-form';

import { useAuthContext } from 'src/auth/hooks';
import { getErrorMessage } from 'src/auth/utils';
import { signInWithPassword } from 'src/auth/context/jwt';

// ----------------------------------------------------------------------

const ACCOUNT_FIELDS = [
  'civility',
  'firstname',
  'lastname',
  'email',
  'password',
  'confirmPassword',
];

const INSTITUTE_DEFAULTS = {
  instituteLabel: '',
  instituteEmail: '',
  instituteSiteweb: '',
  address1: '',
  zipcode: '',
  city: '',
  legalForm: '',
  siren: '',
  siret: '',
  vatNumber: '',
  rcsCity: '',
};

const ACCOUNT_DEFAULTS = {
  civility: '',
  firstname: '',
  lastname: '',
  email: '',
  password: '',
  confirmPassword: '',
};

// ----------------------------------------------------------------------

export function DevenirPartenaireView() {
  const { t } = useTranslate('partner');
  const theme = useTheme();
  const router = useRouter();
  const showPassword = useBoolean();

  const { user, authenticated, checkUserSession } = useAuthContext();

  // Utilisateur déjà connecté : l'institut est rattaché à son compte, l'étape « Votre compte » est sautée
  const isAuth = !!authenticated && !!user;
  // Un administrateur de la plateforme crée les instituts depuis le back-office (actifs, sans adhésion)
  const isPlatformAdmin = isAuth && user?.platformRole === 'ADMIN';

  // Compte créé lors d'une tentative précédente (création de l'institut échouée) : ne pas le recréer
  const accountCreated = useRef(false);
  // Email du compte créé mais pas encore connecté
  const registeredEmail = useRef(null);

  const [activeStep, setActiveStep] = useState(0);
  const currentStep = isAuth ? 1 : activeStep;

  const STEPS = isAuth ? [t('step_institute')] : [t('step_account'), t('step_institute')];

  const InstituteSchema = z.object({
    instituteLabel: z.string().min(1, { message: t('validation_institute_name_required') }),
    instituteEmail: z.email({ message: t('validation_email_invalid') }).or(z.literal('')),
    instituteSiteweb: z.string(),
    address1: z.string(),
    zipcode: z.string(),
    city: z.string(),
    legalForm: z.string(),
    siren: z.string().max(9, { message: t('validation_siren_max') }),
    siret: z.string().max(14, { message: t('validation_siret_max') }),
    vatNumber: z.string(),
    rcsCity: z.string(),
  });

  // Règles alignées sur l'API (POST /api/auth/register) : civilité, prénom, nom requis, mot de passe de 8 caractères min.
  const AccountSchema = z.object({
    civility: z.string().min(1, { message: t('validation_civility_required') }),
    firstname: z
      .string()
      .trim()
      .min(1, { message: t('validation_firstname_required') }),
    lastname: z
      .string()
      .trim()
      .min(1, { message: t('validation_lastname_required') }),
    email: z
      .string()
      .min(1, { message: t('validation_email_required') })
      .email({ message: t('validation_email_invalid') }),
    password: z.string().min(8, { message: t('validation_password_min_8') }),
    confirmPassword: z.string().min(1, { message: t('validation_confirm_password_required') }),
  });

  const FullSchema = isAuth
    ? InstituteSchema
    : AccountSchema.extend(InstituteSchema.shape).refine(
        (data) => data.password === data.confirmPassword,
        {
          message: t('validation_passwords_mismatch'),
          path: ['confirmPassword'],
          // Comparer seulement quand les deux champs sont valides (indépendamment de l'étape institut)
          when: (payload) =>
            AccountSchema.pick({ password: true, confirmPassword: true }).safeParse(payload.value)
              .success,
        }
      );

  const methods = useForm({
    mode: 'onSubmit',
    resolver: zodResolver(FullSchema),
    defaultValues: { ...ACCOUNT_DEFAULTS, ...INSTITUTE_DEFAULTS },
  });

  const {
    trigger,
    setError,
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  const handleNext = async () => {
    const isValid = await trigger(ACCOUNT_FIELDS);
    if (isValid) {
      setActiveStep(1);
    }
  };

  const handleBack = () => {
    setActiveStep(0);
  };

  const createAccount = async (data) => {
    // Compte déjà créé lors d'un essai précédent (connexion en échec) : ne pas le recréer
    if (registeredEmail.current === data.email) {
      await signInWithPassword({ email: data.email, password: data.password });
      accountCreated.current = true;
      return;
    }

    try {
      await axios.post(
        endpoints.auth.signUp,
        {
          civility: data.civility,
          firstname: data.firstname.trim(),
          lastname: data.lastname.trim(),
          email: data.email,
          password: data.password,
        },
        // Erreurs de validation (ex. email déjà utilisé) affichées sur les champs : pas de log console
        { expectedStatuses: [422] }
      );
      registeredEmail.current = data.email;
    } catch (error) {
      const violations = error?.violations || [];
      const accountViolations = violations.filter((v) => ACCOUNT_FIELDS.includes(v.propertyPath));

      if (accountViolations.length) {
        accountViolations.forEach((v) => setError(v.propertyPath, { message: v.message }));
        setActiveStep(0);
        const handled = new Error(t('account_fix_errors'));
        handled.handled = true;
        throw handled;
      }
      throw error;
    }

    // L'inscription ne renvoie pas de jeton : connexion avec les identifiants saisis
    await signInWithPassword({ email: data.email, password: data.password });
    accountCreated.current = true;
  };

  const onSubmit = handleSubmit(async (data) => {
    try {
      if (!isAuth && !accountCreated.current) {
        await createAccount(data);
      }

      await axios.post(endpoints.institute.list, {
        label: data.instituteLabel,
        email: data.instituteEmail || null,
        siteweb: data.instituteSiteweb || null,
        address: {
          address1: data.address1 || null,
          address2: null,
          zipcode: data.zipcode || null,
          city: data.city || null,
          countryCode: 'FR',
        },
        legalForm: data.legalForm || null,
        siren: data.siren || null,
        siret: data.siret || null,
        vatNumber: data.vatNumber || null,
        rcsCity: data.rcsCity || null,
      });

      // Recharge l'utilisateur (nouvelle appartenance à l'institut) avant d'ouvrir l'espace institut
      await checkUserSession?.();

      toast.success(t('success_toast'));
      router.push(paths.dashboard.espaceInstitut.root);
    } catch (error) {
      if (!error?.handled) {
        console.error(error);
      }
      toast.error(
        accountCreated.current
          ? t('institute_creation_error_account_ok')
          : getErrorMessage(error, t('error_toast'))
      );
    }
  });

  const renderHeader = () => (
    <Stack spacing={2} sx={{ textAlign: 'center', mb: { xs: 4, md: 6 } }}>
      <Box
        sx={{
          mx: 'auto',
          width: 64,
          height: 64,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 2,
          bgcolor: varAlpha(theme.vars.palette.primary.mainChannel, 0.08),
          color: 'primary.main',
        }}
      >
        <Iconify icon="solar:buildings-2-bold-duotone" width={36} />
      </Box>

      <Typography variant="h3" sx={{ fontWeight: 800 }}>
        {t('title')}
      </Typography>

      <Typography variant="body1" sx={{ color: 'text.secondary', maxWidth: 480, mx: 'auto' }}>
        {t('subtitle')}
      </Typography>
    </Stack>
  );

  const renderStepper = () => (
    <Stepper activeStep={isAuth ? 0 : activeStep} alternativeLabel sx={{ mb: 4 }}>
      {STEPS.map((label) => (
        <Step key={label}>
          <StepLabel>{label}</StepLabel>
        </Step>
      ))}
    </Stepper>
  );

  const renderPasswordAdornments = () => ({
    startAdornment: (
      <InputAdornment position="start">
        <Iconify
          icon="solar:lock-keyhole-bold-duotone"
          width={22}
          sx={{ color: 'text.disabled' }}
        />
      </InputAdornment>
    ),
    endAdornment: (
      <InputAdornment position="end">
        <IconButton onClick={showPassword.onToggle} edge="end">
          <Iconify icon={showPassword.value ? 'solar:eye-bold' : 'solar:eye-closed-bold'} />
        </IconButton>
      </InputAdornment>
    ),
  });

  const renderAccountStep = () => (
    <Stack spacing={3} sx={{ display: currentStep === 0 ? 'flex' : 'none' }}>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        {t('personal_info')}
      </Typography>

      <Box
        sx={{
          rowGap: 3,
          columnGap: 2,
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: '160px repeat(2, 1fr)' },
        }}
      >
        <Field.Select name="civility" label={t('civility')}>
          <MenuItem value="M">{t('civility_mr')}</MenuItem>
          <MenuItem value="MME">{t('civility_mrs')}</MenuItem>
          <MenuItem value="MLLE">{t('civility_miss')}</MenuItem>
          <MenuItem value="AUTRE">{t('civility_other')}</MenuItem>
        </Field.Select>
        <Field.Text
          name="firstname"
          label={t('firstname')}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Iconify
                    icon="solar:user-bold-duotone"
                    width={22}
                    sx={{ color: 'text.disabled' }}
                  />
                </InputAdornment>
              ),
            },
          }}
        />
        <Field.Text
          name="lastname"
          label={t('lastname')}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Iconify
                    icon="solar:user-bold-duotone"
                    width={22}
                    sx={{ color: 'text.disabled' }}
                  />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      <Field.Text
        name="email"
        label={t('email')}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Iconify
                  icon="solar:letter-bold-duotone"
                  width={22}
                  sx={{ color: 'text.disabled' }}
                />
              </InputAdornment>
            ),
          },
        }}
      />

      <Box
        sx={{
          rowGap: 3,
          columnGap: 2,
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)' },
        }}
      >
        <Field.Text
          name="password"
          label={t('password')}
          helperText={t('password_hint')}
          type={showPassword.value ? 'text' : 'password'}
          slotProps={{ input: renderPasswordAdornments() }}
        />
        <Field.Text
          name="confirmPassword"
          label={t('confirm_password')}
          type={showPassword.value ? 'text' : 'password'}
          slotProps={{ input: renderPasswordAdornments() }}
        />
      </Box>

      <Button
        size="large"
        variant="contained"
        onClick={handleNext}
        endIcon={<Iconify icon="eva:arrow-forward-fill" />}
        sx={{ alignSelf: 'flex-end', minWidth: 200 }}
      >
        {t('next')}
      </Button>
    </Stack>
  );

  const renderInstituteStep = () => (
    <Stack spacing={3} sx={{ display: currentStep === 1 ? 'flex' : 'none' }}>
      {isAuth && (
        <Alert severity="info" icon={<Iconify icon="solar:user-check-bold" />}>
          {t('connected_as', {
            name: [user.firstname, user.lastname].filter(Boolean).join(' ') || user.email,
          })}
        </Alert>
      )}

      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        {t('institute_info')}
      </Typography>

      <Box
        sx={{
          rowGap: 3,
          columnGap: 2,
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)' },
        }}
      >
        <Field.Text
          name="instituteLabel"
          label={t('institute_name')}
          sx={{ gridColumn: '1 / -1' }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Iconify
                    icon="solar:buildings-2-bold-duotone"
                    width={22}
                    sx={{ color: 'text.disabled' }}
                  />
                </InputAdornment>
              ),
            },
          }}
        />
        <Field.Text name="instituteEmail" label={t('institute_email')} />
        <Field.Text name="instituteSiteweb" label={t('website')} />
      </Box>

      <Typography variant="subtitle2" sx={{ mt: 1, color: 'text.secondary' }}>
        {t('address_section')}
      </Typography>

      <Box
        sx={{
          rowGap: 3,
          columnGap: 2,
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)' },
        }}
      >
        <Field.Text name="address1" label={t('address')} sx={{ gridColumn: '1 / -1' }} />
        <Field.Text name="zipcode" label={t('zipcode')} />
        <Field.Text name="city" label={t('city')} />
      </Box>

      <Typography variant="subtitle2" sx={{ mt: 1, color: 'text.secondary' }}>
        {t('legal_info')}
      </Typography>

      <Box
        sx={{
          rowGap: 3,
          columnGap: 2,
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)' },
        }}
      >
        <Field.Text name="legalForm" label={t('legal_form')} />
        <Field.Text name="siren" label={t('siren')} slotProps={{ htmlInput: { maxLength: 9 } }} />
        <Field.Text name="siret" label={t('siret')} slotProps={{ htmlInput: { maxLength: 14 } }} />
        <Field.Text name="vatNumber" label={t('vat_number')} />
        <Field.Text name="rcsCity" label={t('rcs_city')} />
      </Box>

      <Stack
        direction="row"
        spacing={2}
        sx={{ justifyContent: isAuth ? 'flex-end' : 'space-between', pt: 1 }}
      >
        {!isAuth && (
          <Button
            size="large"
            variant="outlined"
            onClick={handleBack}
            startIcon={<Iconify icon="eva:arrow-back-fill" />}
          >
            {t('back')}
          </Button>
        )}

        <LoadingButton
          size="large"
          type="submit"
          variant="contained"
          loading={isSubmitting}
          endIcon={<Iconify icon="eva:checkmark-circle-2-fill" />}
          sx={{ minWidth: 200 }}
        >
          {t('create_institute')}
        </LoadingButton>
      </Stack>
    </Stack>
  );

  if (isPlatformAdmin) {
    return (
      <Container maxWidth="md" sx={{ py: { xs: 8, md: 12 } }}>
        {renderHeader()}

        <Card sx={{ p: { xs: 3, md: 5 } }}>
          <Stack spacing={3} alignItems="flex-start">
            <Alert severity="info" sx={{ width: 1 }}>
              {t('platform_admin_notice')}
            </Alert>
            <Button
              component={RouterLink}
              href={paths.dashboard.institute.new}
              variant="contained"
              startIcon={<Iconify icon="mingcute:add-line" />}
            >
              {t('platform_admin_create')}
            </Button>
          </Stack>
        </Card>
      </Container>
    );
  }

  return (
    <Container maxWidth="md" sx={{ py: { xs: 8, md: 12 } }}>
      {renderHeader()}

      <Card sx={{ p: { xs: 3, md: 5 } }}>
        {renderStepper()}

        <Form methods={methods} onSubmit={onSubmit}>
          {!isAuth && renderAccountStep()}
          {renderInstituteStep()}
        </Form>
      </Card>

      {!isAuth && (
        <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', mt: 4 }}>
          {t('already_account')}{' '}
          <Typography
            component="a"
            href={`${paths.auth.jwt.signIn}?${new URLSearchParams({ returnTo: paths.devenirPartenaire })}`}
            variant="subtitle2"
            sx={{
              color: 'primary.main',
              textDecoration: 'none',
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            {t('sign_in')}
          </Typography>
        </Typography>
      )}
    </Container>
  );
}
