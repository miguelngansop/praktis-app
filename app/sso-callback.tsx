import { Redirect } from 'expo-router';

/** Lien de retour OAuth (`praktis://sso-callback`) : Clerk a déjà activé la session. */
export default function SsoCallback() {
  return <Redirect href="/" />;
}
