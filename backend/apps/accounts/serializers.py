"""Serializers for Accounts app."""
from django.contrib.auth.password_validation import validate_password
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import User

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'role', 'is_active', 'date_joined', 'is_self_registered']
        read_only_fields = ['id', 'date_joined', 'is_self_registered']


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Adds user details and role to the JWT login response."""
    def validate(self, attrs):
        data = super().validate(attrs)
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'email': self.user.email,
            'name': f"{self.user.first_name} {self.user.last_name}".strip() or self.user.username,
            'role': self.user.role,
            'is_self_registered': self.user.is_self_registered,
        }
        return data


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password', 'first_name', 'last_name', 'role']

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


# Bump this when the Terms or Privacy Policy text changes materially.
TERMS_VERSION = '2026-12'


class PublicRegisterSerializer(serializers.ModelSerializer):
    """Open sign-up for Viewers and Buyers. Staff roles can never be requested here."""
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    role = serializers.ChoiceField(choices=[User.Role.VIEWER, User.Role.BUYER])
    email = serializers.EmailField(required=True)
    first_name = serializers.CharField(required=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    accept_terms = serializers.BooleanField(write_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password', 'first_name', 'last_name', 'role', 'accept_terms']
        read_only_fields = ['id']

    def validate_accept_terms(self, value):
        if value is not True:
            raise serializers.ValidationError('You must accept the Terms & Conditions and Privacy Policy.')
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate(self, attrs):
        candidate = User(
            username=attrs.get('username', ''),
            email=attrs.get('email', ''),
            first_name=attrs.get('first_name', ''),
            last_name=attrs.get('last_name', ''),
        )
        try:
            validate_password(attrs['password'], user=candidate)
        except Exception as exc:  # DjangoValidationError -> DRF field error
            messages = getattr(exc, 'messages', [str(exc)])
            raise serializers.ValidationError({'password': list(messages)})
        return attrs

    def create(self, validated_data):
        validated_data.pop('accept_terms', None)
        password = validated_data.pop('password')
        user = User(
            **validated_data,
            is_self_registered=True,
            terms_accepted_at=timezone.now(),
            terms_version=TERMS_VERSION,
        )
        user.set_password(password)
        user.save()
        return user
