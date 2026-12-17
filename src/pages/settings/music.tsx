import SettingsLayout from '@app/components/Settings/SettingsLayout';
import SettingsMusic from '@app/components/Settings/SettingsMusic';
import useRouteGuard from '@app/hooks/useRouteGuard';
import { Permission } from '@app/hooks/useUser';
import type { NextPage } from 'next';

const MusicSettingsPage: NextPage = () => {
  useRouteGuard(Permission.ADMIN);
  return (
    <SettingsLayout>
      <SettingsMusic />
    </SettingsLayout>
  );
};

export default MusicSettingsPage;
