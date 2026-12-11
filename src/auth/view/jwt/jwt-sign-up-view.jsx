'use client';

import * as z from 'zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useBoolean } from 'minimal-shared/hooks';
import { zodResolver } from '@hookform/resolvers/zod';

import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';

import { toast } from 'src/components/snackbar';
import { Iconify } from 'src/components/iconify';
import { Form, Field, schemaUtils } from 'src/components/hook-form';

import { signUp } from '../../context/jwt';
import { useAuthContext } from '../../hooks';
import { getErrorMessage } from '../../utils';
import { FormHead } from '../../components/form-head';
import { SignUpTerms } from '../../components/sign-up-terms';

// ----------------------------------------------------------------------

// Valeurs de CivilityEnum côté API
const CIVILITY_VALUES = ['M', 'MME', 'MLLE', 'AUTRE'];

// Champs du formulaire, identiques aux propriétés de l'API (violations mappées sur les champs)
const FORM_FIELDS = ['civility', 'firstname', 'lastname', 'email', 'password'];

export function JwtSignUpView() {
  const router = useRouter();

  const { t } = useTranslate('auth');

  const showPassword = useBoolean();

  const { checkUserSession } = useAuthContext();

  const SignUpSchema = z.object({
    civility: z.string().min(1, { message: t('sign_up_civility_required') }),
    firstname: z.string().trim().min(1, { message: t('sign_up_first_name_required') }),
    lastname: z.string().trim().min(1, { message: t('sign_up_last_name_required') }),
    email: schemaUtils.email(),
    password: z
      .string()
      .min(1, { message: t('sign_up_password_required') })
      .min(8, { message: t('sign_up_password_min') }),
  });

  const [errorMessage, setErrorMessage] = useState(null);

  const defaultValues = {
    civility: '',
    firstname: '',
    lastname: '',
    email: '',
    password: '',
  };

  const methods = useForm({
    resolver: zodResolver(SignUpSchema),
    defaultValues,
  });

  const {
    setError,
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  const onSubmit = handleSubmit(async (data) => {
    setErrorMessage(null);
    try {
      await signUp({
        civility: data.civility,
        firstname: data.firstname.trim(),
        lastname: data.lastname.trim(),
        email: data.email,
        password: data.password,
      });
      await checkUserSession?.();

      // Compte créé et connecté : la garde « invité » redirige vers l'espace de l'utilisateur
      router.refresh();
    } catch (error) {
      // Compte créé mais connexion automatique en échec : l'utilisateur se connecte lui-même
      if (error?.accountCreated) {
        toast.success(t('sign_up_created_sign_in'));
        router.push(paths.auth.jwt.signIn);
        return;
      }

      // Erreurs de validation de l'API (ex. email déjà utilisé) : affichées sous les champs
      const fieldViolations = (error?.violations || []).filter((violation) =>
        FORM_FIELDS.includes(violation.propertyPath)
      );

      if (fieldViolations.length) {
        fieldViolations.forEach((violation) =>
          setError(violation.propertyPath, { type: 'server', message: violation.message })
        );
        setErrorMessage(t('sign_up_fix_errors'));
        return;
      }

      console.error(error);
      setErrorMessage(getErrorMessage(error, t('sign_up_error')));
    }
  });

  const renderForm = () => (
    <Box sx={{ gap: 3, display: 'flex', flexDirection: 'column' }}>
      <Box
        sx={{ display: 'flex', gap: { xs: 3, sm: 2 }, flexDirection: { xs: 'column', sm: 'row' } }}
      >
        <Field.Select
          name="civility"
          label={t('sign_up_civility')}
          slotProps={{ inputLabel: { shrink: true } }}
          sx={{ flexShrink: 0, width: { sm: 140 } }}
        >
          {CIVILITY_VALUES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(`sign_up_civility_${value.toLowerCase()}`)}
            </MenuItem>
          ))}
        </Field.Select>
        <Field.Text
          name="firstname"
          label={t('sign_up_first_name')}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <Field.Text
          name="lastname"
          label={t('sign_up_last_name')}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Box>

      <Field.Text name="email" label={t('sign_up_email_label')} slotProps={{ inputLabel: { shrink: true } }} />

      <Field.Text
        name="password"
        label={t('sign_up_password_label')}
        placeholder={t('sign_up_password_placeholder')}
        type={showPassword.value ? 'text' : 'password'}
        slotProps={{
          inputLabel: { shrink: true },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton onClick={showPassword.onToggle} edge="end">
                  <Iconify icon={showPassword.value ? 'solar:eye-bold' : 'solar:eye-closed-bold'} />
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />

      <Button
        fullWidth
        color="inherit"
        size="large"
        type="submit"
        variant="contained"
        loading={isSubmitting}
        loadingIndicator={t('sign_up_button_loading')}
      >
        {t('sign_up_button')}
      </Button>
    </Box>
  );

  return (
    <>
      <FormHead
        title={t('sign_up_title')}
        description={
          <>
            {`${t('sign_up_already_account')} `}
            <Link component={RouterLink} href={paths.auth.jwt.signIn} variant="subtitle2">
              {t('sign_up_sign_in_link')}
            </Link>
          </>
        }
        sx={{ textAlign: { xs: 'center', md: 'left' } }}
      />

      {!!errorMessage && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {errorMessage}
        </Alert>
      )}

      <Form methods={methods} onSubmit={onSubmit}>
        {renderForm()}
      </Form>

      <SignUpTerms />
    </>
  );
}
