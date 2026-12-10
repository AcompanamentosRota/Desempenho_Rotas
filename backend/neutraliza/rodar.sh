set -e
python neutraliza/extrair.py saida/neutraliza
cd saida/neutraliza
gzip -9 dados.json
openssl rand -out k.bin 32
openssl enc -aes-256-cbc -pbkdf2 -salt -in dados.json.gz -out dados.enc -pass file:k.bin
openssl pkeyutl -encrypt -pubin -inkey ../../neutraliza/pub.pem -pkeyopt rsa_padding_mode:oaep -in k.bin -out k.enc
rm -f k.bin dados.json.gz
ls -la
