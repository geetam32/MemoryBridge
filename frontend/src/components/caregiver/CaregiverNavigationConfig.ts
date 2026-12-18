import {
  BarChart3,
  BellRing,
  Cake,
  CalendarClock,
  CheckSquare,
  Clock,
  Film,
  HeartHandshake,
  Images,
  LayoutDashboard,
  MessageCircleHeart,
  Network,
  Settings,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface CaregiverNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export interface CaregiverNavGroup {
  group: string;
  items: CaregiverNavItem[];
}

export const CAREGIVER_NAV_GROUPS: CaregiverNavGroup[] = [
  {
    group: 'Workspace',
    items: [
      { to: '/caregiver/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/caregiver/patient', label: 'Patients', icon: UserCog },
      { to: '/caregiver/family', label: 'Family Connections', icon: Users },
      { to: '/caregiver/celebrations', label: 'Family Celebrations', icon: Cake },
    ],
  },
  {
    group: 'Memory Studio',
    items: [
      { to: '/caregiver/memories', label: 'Memory Library', icon: Images },
      { to: '/caregiver/memory-graph', label: 'Memory Graph', icon: Network },
      { to: '/caregiver/timeline', label: 'Life Timeline', icon: Clock },
      { to: '/caregiver/videos', label: 'AI Film Studio', icon: Film },
      { to: '/caregiver/approvals', label: 'Approval Center', icon: CheckSquare },
    ],
  },
  {
    group: 'Care & Support',
    items: [
      { to: '/caregiver/everyday', label: 'Everyday Care', icon: HeartHandshake },
      { to: '/caregiver/sessions', label: 'Guided Sessions', icon: CalendarClock },
      { to: '/caregiver/companion', label: 'AI Companion', icon: MessageCircleHeart },
      { to: '/caregiver/insights', label: 'Activity Insights', icon: BarChart3 },
      { to: '/caregiver/alerts', label: 'Help & Alerts', icon: BellRing },
    ],
  },
  {
    group: 'Preferences',
    items: [{ to: '/caregiver/settings', label: 'Settings', icon: Settings }],
  },
];
