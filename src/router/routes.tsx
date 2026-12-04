import { createBrowserRouter } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { HomePage } from '@/pages/HomePage'
import { AboutPage } from '@/pages/AboutPage'
import { AskPage } from '@/pages/AskPage'
import { ComplaintPage } from '@/pages/ComplaintPage'
import { TrackComplaintPage } from '@/pages/TrackComplaintPage'
import { FeedbackPage } from '@/pages/FeedbackPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { OfficerLoginPage } from '@/pages/officer/OfficerLoginPage'
import { OfficerDashboardPage } from '@/pages/officer/OfficerDashboardPage'
import { OfficerComplaintDetailPage } from '@/pages/officer/OfficerComplaintDetailPage'

export const router = createBrowserRouter([
  {
    path: '/onboarding',
    element: <PlaceholderPage titleKey="app.name" />,
  },
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'ask', element: <AskPage /> },
      { path: 'report', element: <ComplaintPage /> },
      { path: 'complaints', element: <ComplaintPage /> },
      { path: 'complaints/:id', element: <TrackComplaintPage /> },
      { path: 'officer/login', element: <OfficerLoginPage /> },
      { path: 'officer', element: <OfficerDashboardPage /> },
      { path: 'officer/complaints/:id', element: <OfficerComplaintDetailPage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'feedback', element: <FeedbackPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
