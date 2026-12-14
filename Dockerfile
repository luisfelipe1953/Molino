FROM httpd:2.4-alpine
# Activa mod_rewrite y .htaccess (las redirecciones de /?lote= y / -> /recorrido/ viven ahí)
RUN sed -i -e 's/^#\(LoadModule rewrite_module\)/\1/' \
           -e '/<Directory "\/usr\/local\/apache2\/htdocs">/,/<\/Directory>/ s/AllowOverride None/AllowOverride All/' \
           conf/httpd.conf
COPY . /usr/local/apache2/htdocs/
EXPOSE 80
