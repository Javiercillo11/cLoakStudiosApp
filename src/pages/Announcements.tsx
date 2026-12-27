import { AdminHeader } from '../components/AdminTabs'
import { AnnouncementsSection } from '../components/AnnouncementsSection'
import { DiscountCodesSection } from '../components/DiscountCodesSection'

export function Announcements() {
  return (
    <>
      <AdminHeader eyebrow="Panel de control" title="Anuncios" />
      <AnnouncementsSection />
      <DiscountCodesSection />
    </>
  )
}
