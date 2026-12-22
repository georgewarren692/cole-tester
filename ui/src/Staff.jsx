// Who is testing. Shared by every screen, so each saved test and printed report says who did it.
import { createContext, useContext } from 'react'
export const StaffContext = createContext({ settings: { staff: [], current: '' }, save: async () => {} })
export const useStaff = () => useContext(StaffContext)
