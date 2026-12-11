'use client';

import { mutate } from 'swr';

import axios, { endpoints, revokeRefreshToken } from 'src/lib/axios';

import { setSession } from './utils';

// ----------------------------------------------------------------------

/** **************************************
 * Sign in
 *************************************** */
export const signInWithPassword = async ({ email, password }) => {
  try {
    const params = { email, password };

    const res = await axios.post(endpoints.auth.signIn, params);

    const { access_token, refresh_token } = res.data;

    if (!access_token) {
      throw new Error('La connexion a échoué. Veuillez réessayer.');
    }

    setSession(access_token, refresh_token);
  } catch (error) {
    console.error('Error during sign in:', error);
    throw error;
  }
};

/** **************************************
 * Sign up
 *************************************** */
export const signUp = async ({ civility, email, password, firstname, lastname }) => {
  // Champs attendus par POST /api/auth/register (entité User)
  const params = {
    civility,
    email,
    password,
    firstname,
    lastname,
  };

  // Erreurs de validation (ex. email déjà utilisé) affichées sur les champs : pas de log console
  await axios.post(endpoints.auth.signUp, params, { expectedStatuses: [422] });

  // L'inscription ne renvoie pas de jeton : connexion avec les identifiants saisis
  try {
    await signInWithPassword({ email, password });
  } catch (error) {
    // Le compte existe : ne pas laisser croire que l'inscription a échoué
    error.accountCreated = true;
    throw error;
  }
};

/** **************************************
 * Forgot / reset password
 *************************************** */
export const requestPasswordReset = async (email) => {
  // L'API répond toujours 200 pour ne pas révéler l'existence d'un compte
  await axios.post(endpoints.auth.forgotPassword, { email });
};

export const resetPassword = async (token, newPassword) => {
  await axios.post(endpoints.auth.resetPassword(token), { newPassword });
};

/** **************************************
 * Sign out
 *************************************** */
export const signOut = async () => {
  try {
    // Le jeton de renouvellement est supprimé côté serveur (sans bloquer la déconnexion)
    await revokeRefreshToken();

    await setSession(null);

    // Données de l'utilisateur déconnecté : tout le cache SWR est vidé (poste partagé)
    await mutate(() => true, undefined, { revalidate: false });

    try {
      // L'institut choisi appartient à l'utilisateur déconnecté
      localStorage.removeItem('gettested-current-institute');
    } catch {
      // stockage indisponible
    }
  } catch (error) {
    console.error('Error during sign out:', error);
    throw error;
  }
};
