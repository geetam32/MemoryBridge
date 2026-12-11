import { Moon, Sun } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { Button } from '../ui/Button';

export function CaregiverThemeToggle() {
  const { caregiverTheme, toggleCaregiverTheme } = useAppContext();
  const isNight = caregiverTheme === 'night';

  return (
    <Button
      type="button"
      variant={isNight ? 'soft' : 'secondary'}
      size="sm"
      onClick={toggleCaregiverTheme}
      aria-pressed={isNight}
      aria-label={isNight ? 'Switch caregiver theme to day mode' : 'Switch caregiver theme to night mode'}
      style={{ minHeight: '40px' }}
    >
      {isNight ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}
      <span>{isNight ? 'Night Mode' : 'Day Mode'}</span>
    </Button>
  );
}
