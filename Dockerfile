FROM php:8.2-apache

# MySQL driver, plus the Apache modules your .htaccess uses
RUN docker-php-ext-install pdo_mysql \
 && a2enmod rewrite headers

# Allow 5 MB uploads (PHP's default is 2 MB)
RUN printf 'upload_max_filesize=6M\npost_max_size=8M\n' > /usr/local/etc/php/conf.d/uploads.ini

COPY . /var/www/html/

# Let PHP (www-data) save uploaded files
RUN mkdir -p /var/www/html/api/storage/uploads \
 && chown -R www-data:www-data /var/www/html/api/storage

# Listen on the port the host provides (80 if none)
ENV PORT=80
RUN sed -i 's/^Listen 80$/Listen ${PORT}/' /etc/apache2/ports.conf \
 && sed -i 's/<VirtualHost \*:80>/<VirtualHost *:${PORT}>/' /etc/apache2/sites-available/000-default.conf

# Fix ownership again at startup, in case storage is mounted there
CMD ["sh", "-c", "chown -R www-data:www-data /var/www/html/api/storage && exec apache2-foreground"]
