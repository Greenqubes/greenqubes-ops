import type { Metadata } from 'next'
import { Barlow, Barlow_Semi_Condensed } from 'next/font/google'
import { Suspense } from 'react'
import { ThemeProvider }       from '@/components/ThemeProvider'
import { ToastProvider }       from '@/components/Toast'
import { ErrorBoundary }       from '@/components/ErrorBoundary'
import { FloatingChatWrapper } from '@/components/FloatingChatWrapper'
import { BugReportButton }     from '@/components/BugReportButton'
import './globals.css'

// Barlow is modelled on highway and road signage, which suits a signage
// company. Semi Condensed for headings so titles fit on a phone, regular
// width for body text. (Replaced Fraunces + IBM Plex Sans, 2026-12-03.)
const display = Barlow_Semi_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
})

const body = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Greenqubes Ops',
  description: 'Internal operations platform',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        {/* CJK + Bengali: system fonts handle these on all target devices */}
      </head>
      <body className="font-body antialiased">
        <ThemeProvider>
          <ErrorBoundary>
            <ToastProvider>
              {children}
              <BugReportButton />
            </ToastProvider>
            <Suspense fallback={null}>
              <FloatingChatWrapper />
            </Suspense>
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  )
}
