import type { RouteObject } from 'react-router-dom'
import { AppLayout } from './layout/AppLayout'
import { RootLayout } from './layout/RootLayout'
import { RedirectIfSignedIn, RequireAuth } from '@/features/auth/RouteGuards'
import { LandingPage } from '@/features/landing/LandingPage'
import { RouteError } from './layout/RouteError'
import { GoogleDeletionCallbackPage } from '@/features/profile/GoogleDeletionCallbackPage'
import { googleDeletionCallbackPath } from '@/features/profile/googleDeletionCallback'
import { NotFoundPage } from './NotFoundPage'
import type { TitleHandle } from './layout/PageTitle'
import {
  FocusPage,
  ForgotPasswordPage,
  GoogleCallbackPage,
  InsightsPage,
  NotesPage,
  PrivacyPage,
  ProfilePage,
  ResetPasswordPage,
  SignInPage,
  SignUpPage,
  StyleguidePage,
  SurveyPage,
  TermsPage,
  TodayPage,
  VerifyEmailPage,
  WeekPage,
} from './pages'

const titled = (title: TitleHandle['title']): TitleHandle => ({ title })

// Route map from docs/05-screen-map.md (R1). `handle.title` names the browser tab.
export const routes: RouteObject[] = [
  {
    path: googleDeletionCallbackPath,
    element: <GoogleDeletionCallbackPage />,
    errorElement: <RouteError />,
  },
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <LandingPage /> },
      {
        element: <AppLayout />,
        children: [
          { path: '/today', element: <TodayPage />, handle: titled('pages.today.title') },
          { path: '/week', element: <WeekPage />, handle: titled('pages.week.title') },
          { path: '/focus', element: <FocusPage />, handle: titled('pages.focus.title') },
          { path: '/insights', element: <InsightsPage />, handle: titled('pages.insights.title') },
          { path: '/notes', element: <NotesPage />, handle: titled('pages.notes.title') },
          { path: '/profile', element: <ProfilePage />, handle: titled('pages.profile.title') },
        ],
      },
      {
        element: <RedirectIfSignedIn />,
        children: [
          { path: '/sign-in', element: <SignInPage />, handle: titled('pages.signIn.title') },
          { path: '/sign-up', element: <SignUpPage />, handle: titled('pages.signUp.title') },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          { path: '/sign-up/survey', element: <SurveyPage />, handle: titled('auth.survey.title') },
        ],
      },
      { path: '/auth/google/callback', element: <GoogleCallbackPage /> },
      {
        path: '/forgot-password',
        element: <ForgotPasswordPage />,
        handle: titled('auth.forgot.title'),
      },
      {
        path: '/reset-password',
        element: <ResetPasswordPage />,
        handle: titled('auth.reset.title'),
      },
      { path: '/verify-email', element: <VerifyEmailPage />, handle: titled('auth.verify.title') },
      { path: '/privacy', element: <PrivacyPage />, handle: titled('pages.privacy.title') },
      { path: '/terms', element: <TermsPage />, handle: titled('pages.terms.title') },
      { path: '/styleguide', element: <StyleguidePage />, handle: titled('styleguide.title') },
      { path: '*', element: <NotFoundPage />, handle: titled('pages.notFound.title') },
    ],
  },
]
