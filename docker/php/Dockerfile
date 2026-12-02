# PHP 8.2 + Apache，設定盡量接近一般正式主機
FROM php:8.2-apache

RUN docker-php-ext-install pdo_mysql \
 && a2enmod rewrite headers \
 # 讓專案裡的 .htaccess 生效（禁止存取設定檔、資料表檔等）
 && sed -ri 's/AllowOverride None/AllowOverride All/g' /etc/apache2/apache2.conf \
 && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
 && printf 'date.timezone = Asia/Taipei\nexpose_php = Off\n' > "$PHP_INI_DIR/conf.d/zz-mlb.ini" \
 && printf 'ServerTokens Prod\nServerSignature Off\n' > /etc/apache2/conf-enabled/zz-mlb.conf
