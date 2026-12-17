import Button from '@app/components/Common/Button';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import SensitiveInput from '@app/components/Common/SensitiveInput';
import useToasts from '@app/hooks/useToasts';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { ArrowDownOnSquareIcon } from '@heroicons/react/24/outline';
import axios from 'axios';
import { Form, Formik } from 'formik';
import { useIntl } from 'react-intl';
import useSWR, { mutate } from 'swr';
import * as Yup from 'yup';

const messages = defineMessages('components.Settings.SettingsMusic', {
  music: 'Music',
  musicsettings: 'Music Settings',
  musicsettingsDescription:
    'Configure music metadata sources for MusicSeerr. Artist and album metadata comes from MusicBrainz and needs no API key.',
  provider: 'Metadata Provider',
  musicbrainz: 'MusicBrainz',
  lastfmApiKey: 'Last.fm API Key',
  lastfmApiKeyTip:
    'Optional. Used for global artist/album charts on the discover page. Get one at last.fm/api/account/create.',
  test: 'Test',
  testing: 'Testing…',
  testSuccess: 'Metadata provider connection established successfully!',
  testFailure: 'Failed to reach the metadata provider.',
  toastSettingsSuccess: 'Settings saved successfully!',
  toastSettingsFailure: 'Something went wrong while saving settings.',
});

interface MetadataSettingsResponse {
  provider: string;
  lastfm: { apiKey: string };
}

interface MetadataTestResponse {
  success: boolean;
  tests: { musicbrainz: string };
}

const SettingsMusic = () => {
  const intl = useIntl();
  const { addToast } = useToasts();
  const { data, error } = useSWR<MetadataSettingsResponse>(
    '/api/v1/settings/metadatas'
  );

  const MusicSettingsSchema = Yup.object().shape({});

  if (!data && !error) {
    return <LoadingSpinner />;
  }

  return (
    <>
      <PageTitle
        title={[
          intl.formatMessage(messages.music),
          intl.formatMessage(globalMessages.settings),
        ]}
      />
      <div className="mb-6">
        <h3 className="heading">
          {intl.formatMessage(messages.musicsettings)}
        </h3>
        <p className="description">
          {intl.formatMessage(messages.musicsettingsDescription)}
        </p>
      </div>
      <div className="section">
        <Formik
          initialValues={{
            lastfmApiKey: data?.lastfm.apiKey ?? '',
          }}
          validationSchema={MusicSettingsSchema}
          enableReinitialize
          onSubmit={async (values) => {
            try {
              await axios.put('/api/v1/settings/metadatas', {
                lastfm: { apiKey: values.lastfmApiKey },
              });
              mutate('/api/v1/settings/metadatas');
              addToast(intl.formatMessage(messages.toastSettingsSuccess), {
                autoDismiss: true,
                appearance: 'success',
              });
            } catch {
              addToast(intl.formatMessage(messages.toastSettingsFailure), {
                autoDismiss: true,
                appearance: 'error',
              });
            }
          }}
        >
          {({ isSubmitting, values, setFieldValue }) => (
            <Form className="section">
              <div className="form-row">
                <label className="text-label">
                  {intl.formatMessage(messages.provider)}
                </label>
                <div className="form-input-area">
                  <div className="mb-1 text-sm font-medium leading-5 text-gray-400 sm:mt-2">
                    {intl.formatMessage(messages.musicbrainz)}
                  </div>
                </div>
              </div>
              <div className="form-row">
                <label htmlFor="lastfmApiKey" className="text-label">
                  {intl.formatMessage(messages.lastfmApiKey)}
                  <span className="label-tip">
                    {intl.formatMessage(messages.lastfmApiKeyTip)}
                  </span>
                </label>
                <div className="form-input-area">
                  <div className="form-input-field">
                    <SensitiveInput
                      as="field"
                      id="lastfmApiKey"
                      name="lastfmApiKey"
                      type="text"
                      autoComplete="off"
                      value={values.lastfmApiKey}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setFieldValue('lastfmApiKey', e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>
              <div className="actions">
                <div className="flex justify-end">
                  <span className="ml-3 inline-flex rounded-md shadow-sm">
                    <Button
                      buttonType="primary"
                      type="submit"
                      disabled={isSubmitting}
                    >
                      <ArrowDownOnSquareIcon />
                      <span>
                        {isSubmitting
                          ? intl.formatMessage(globalMessages.saving)
                          : intl.formatMessage(globalMessages.save)}
                      </span>
                    </Button>
                  </span>
                </div>
              </div>
            </Form>
          )}
        </Formik>
        <div className="mt-4">
          <Button
            buttonType="ghost"
            onClick={async () => {
              try {
                const response = await axios.post<MetadataTestResponse>(
                  '/api/v1/settings/metadatas/test'
                );
                if (response.data.success) {
                  addToast(intl.formatMessage(messages.testSuccess), {
                    autoDismiss: true,
                    appearance: 'success',
                  });
                } else {
                  addToast(intl.formatMessage(messages.testFailure), {
                    autoDismiss: true,
                    appearance: 'error',
                  });
                }
              } catch {
                addToast(intl.formatMessage(messages.testFailure), {
                  autoDismiss: true,
                  appearance: 'error',
                });
              }
            }}
          >
            <span>{intl.formatMessage(messages.test)}</span>
          </Button>
        </div>
      </div>
    </>
  );
};

export default SettingsMusic;
