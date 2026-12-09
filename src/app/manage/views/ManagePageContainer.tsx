'use client';

import { FooterSave } from '@/components/footerSave/FooterSave';
import { MultiSelect } from '@/components/multiSelect/MultiSelect';
import { StyledTextInput } from '@/components/styled/StyledTextInput';
import { Box, Stack, Tooltip, Typography, styled } from '@mui/material';
import { FC, ReactElement, useMemo, useState } from 'react';
import { EmptyStateFallback } from './EmptyStateFallback';
import { order } from '@/utils/orderable';
import { sessionFetch } from '@/utils/sessionFetch';

export const ManagePageContainer = ({
  customFieldAccess,
  client,
  clientId,
  companyId,
  portalId,
}: {
  customFieldAccess: any;
  client: any;
  clientId: string;
  companyId?: string;
  portalId: string;
}) => {
  const [_customFieldAccess, setCustomFieldAccess] = useState<any>(customFieldAccess);

  const [loading, setLoading] = useState(false);

  const [allowedCustomField, setAllowedCustomField] = useState<any>(null);

  const [customFieldsValue, setCustomFieldsValue] = useState<any>(client.customFields || {});

  const [profileData, setProfileData] = useState<any>({});

  const [originalProfileData, setOriginalProfileData] = useState<any>({});

  useMemo(() => {
    if (_customFieldAccess.length > 0) {
      const allowedFields = _customFieldAccess.filter((field: any) => field.permission?.length > 0);
      const getSelectedValuesForMultiSelect = (key: string) => {
        const values = customFieldsValue[key];
        if (!values) {
          return [];
        }
        const customFieldObject = allowedFields.find((el: any) => el.key === key);
        const selectedValues = customFieldObject?.options.filter((el: any) => values.includes(el.key)) || [];

        return selectedValues;
      };
      allowedFields.map((field: any) => {
        profileData[field.key] =
          field?.type === 'multiSelect'
            ? [...getSelectedValuesForMultiSelect(field.key)]
            : customFieldsValue[field.key] || '';
      });
      setOriginalProfileData(profileData);
      setAllowedCustomField(allowedFields);
    } else {
      setAllowedCustomField([]);
    }
  }, [_customFieldAccess]);

  const handleCancel = () => {
    setProfileData({
      ...originalProfileData,
    });
  };

  const handleSave = async () => {
    setLoading(true);
    function transformObject(obj: any) {
      const result: any = {};
      for (const key in obj) {
        if (Array.isArray(obj[key])) {
          result[key] = obj[key].map((item: any) => item.key);
        } else {
          result[key] = obj[key];
        }
      }
      return result;
    }
    const form = transformObject(profileData);

    try {
      const saved = await sessionFetch('/api/client-profile-updates', {
        method: 'POST',
        body: JSON.stringify({ companyId, clientId, portalId, form }),
      });
      // The edits stay on screen with the save button when the save did not go through.
      if (!saved.ok) return;

      const res = await sessionFetch('/api/custom-field-access');
      const client = await sessionFetch(`/api/client?clientId=${clientId}`);
      if (!res.ok || !client.ok) return;
      const { data } = await res.json();
      const updatedClientData = await client.json();

      setCustomFieldsValue(updatedClientData.data?.customFields || {});
      setCustomFieldAccess(data);
    } catch (error: unknown) {
      console.error('Saving the profile failed', error);
    } finally {
      setLoading(false);
    }
  };

  if (allowedCustomField && allowedCustomField.length === 0) {
    return <EmptyStateFallback />;
  }

  return (
    <>
      <Stack
        direction="column"
        sx={{
          padding: { xs: 4, sm: 6 },
          rowGap: 6,
          border: (theme) => `1px solid ${theme.color.borders.border}`,
          borderRadius: (theme) => theme.shape.radius100,
          mt: 4,
        }}
      >
        {allowedCustomField &&
          order(allowedCustomField).map((field: any, key: number) => {
            if (field?.type !== 'multiSelect') {
              let fieldValue = profileData?.[field.key];
              if (field?.type === 'address') {
                fieldValue = fieldValue.fullAddress;
              }
              return (
                <InputContainer key={key}>
                  <Typography variant="md">{field.name}</Typography>
                  <ToolTipDecider show={!field.permission.includes('EDIT')}>
                    <StyledTextInput
                      value={fieldValue || ''}
                      variant="outlined"
                      padding="8px 12px"
                      disabled={!field.permission.includes('EDIT')}
                      key={key}
                      onChange={(e) => {
                        setProfileData((prev: any) => {
                          if (field.type === 'address') {
                            return { ...prev, [field.key]: { fullAddress: e.target.value } };
                          }
                          return { ...prev, [field.key]: e.target.value };
                        });
                      }}
                      type="text"
                    />
                  </ToolTipDecider>
                </InputContainer>
              );
            }
            if (field?.type === 'multiSelect') {
              return (
                <InputContainer key={key}>
                  <Typography variant="md">{field.name}</Typography>
                  <ToolTipDecider show={!field.permission.includes('EDIT')}>
                    <Box>
                      <MultiSelect<{ label: string }>
                        key={key}
                        data={field.options}
                        nameField={(item) => item.label}
                        value={profileData?.[field.key]}
                        getSelectedValue={(value) => {
                          setProfileData((prev: any) => {
                            return { ...prev, [field.key]: value };
                          });
                        }}
                        disabled={!field.permission.includes('EDIT')}
                      />
                    </Box>
                  </ToolTipDecider>
                </InputContainer>
              );
            }
          })}
      </Stack>
      {JSON.stringify(originalProfileData) === JSON.stringify(profileData) ? null : (
        <FooterSave type="2" loading={loading} handleSave={handleSave} handleCancel={handleCancel} />
      )}
    </>
  );
};

const InputContainer = styled(Stack)({
  flexDirection: 'column',
  rowGap: 1.33,
});

const ToolTipDecider: FC<{ children: ReactElement; show: boolean }> = ({ children, show }) => {
  if (show)
    return (
      <Tooltip title="This field cannot be updated." placement="bottom-start">
        {children}
      </Tooltip>
    );

  return children;
};
