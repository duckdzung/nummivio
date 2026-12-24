-- Built-in PostgreSQL normalization avoids requiring privileged CREATE EXTENSION.
CREATE FUNCTION nummivio_search_key(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT translate(regexp_replace(lower(normalize(value, NFD)), U&'[\0300-\036f]', '', 'g'), 'đĐ', 'dd')
$$;
