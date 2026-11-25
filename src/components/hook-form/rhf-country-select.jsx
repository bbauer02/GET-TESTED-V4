import { Controller, useFormContext } from 'react-hook-form';

import { CountrySelect } from '../country-select';

// ----------------------------------------------------------------------

export function RHFCountrySelect({ name, helperText, ...other }) {
  const { control, setValue } = useFormContext();

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState: { error } }) => (
        <CountrySelect
          id={`${name}-rhf-country-select`}
          value={field.value}
          // Effacé par la croix : chaîne vide (message « requis » du schéma plutôt qu'une erreur de type)
          onChange={(event, newValue) => setValue(name, newValue ?? '', { shouldValidate: true })}
          error={!!error}
          helperText={error?.message ?? helperText}
          {...other}
        />
      )}
    />
  );
}
