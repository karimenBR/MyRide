export const metadata = { title: 'MyRide', description: 'Save for your car, one step at a time.' }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>)
}
